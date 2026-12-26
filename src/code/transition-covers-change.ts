import { boxOf, OWN_PROPERTY } from "../lib/transition-classes.ts";
import { join } from "node:path";

import { classSites, tokensOf, utilityOf, variantsOf } from "../lib/classes.ts";
import { attributeOf } from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { sentence } from "../lib/messages.ts";
import { markupRule } from "../lib/template.ts";
import { tailwindMajor } from "../lib/tailwind.ts";

const LIST = /^transition-\[(.+)\]$/;

const WRITES_TRANSFORM = /^(?:skew-|rotate-[xyz]-|transform-|\[transform:)/;

const TRANSFORMS = new Set(["transform", "scale", "translate", "rotate"]);

export const transitionCoversChange = markupRule(
  { functions: list() },
  ({ file, options: { functions }, project: { root }, report }) => {
    let modern: boolean | undefined;
    const isModern = () =>
      (modern ??= (tailwindMajor(join(root, file)) ?? 0) >= 4);
    return classSites(functions, (strings, { attribute, tokens }) => {
      const varied = tokens.filter((token) => variantsOf(token).length > 0);
      for (const { node, text } of strings) {
        for (const token of tokensOf(text)) {
          const [, written = ""] = LIST.exec(utilityOf(token)) ?? [];
          const entries = written.split(",");
          if (!entries.includes("transform") || entries.includes("all")) {
            continue;
          }
          const box = boxOf(token);
          const changes = varied.filter((other) => boxOf(other) === box);
          const missed = OWN_PROPERTY.flatMap(([pattern, property]) => {
            const change = changes.find((other) =>
              pattern.test(utilityOf(other)),
            );
            return change && !entries.includes(property)
              ? [{ change, property }]
              : [];
          });
          if (missed.length === 0 || !isModern()) {
            continue;
          }
          const properties = missed.map(({ property }) => property);
          const kept =
            (!box &&
              attribute?.parent !== undefined &&
              attributeOf(attribute.parent, "style") !== undefined) ||
            changes.some((other) => WRITES_TRANSFORM.test(utilityOf(other)));
          const listed = entries.flatMap((entry) => {
            if (entry !== "transform") {
              return [entry];
            }
            return kept ? [entry, ...properties] : properties;
          });
          const fixed = token.replace(
            /\[[^\]]*\](!?)$/,
            `[${listed.join(",")}]$1`,
          );
          const covers = missed.length > 1 ? "them all" : "both";
          const alternative = entries.every((entry) => TRANSFORMS.has(entry))
            ? `, or ${token.replace(/transition-\[[^\]]*\](!?)$/, "transition-transform$1")}, which covers ${covers}`
            : "";
          const own =
            missed.length > 1
              ? `${sentence(properties, "and")} as their own properties`
              : `${properties.join("")} as its own property`;
          report({
            message: `${token} does not cover ${sentence(
              missed.map(({ change }) => change),
              "or",
            )}, since Tailwind 4 writes ${own} and not as a transform, so the change is instant. Write ${fixed}${alternative}.`,
            node,
          });
        }
      }
    });
  },
);
