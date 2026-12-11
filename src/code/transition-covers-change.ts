import { join } from "node:path";

import {
  CLASS_FUNCTIONS,
  classSites,
  tokensOf,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import { attributeOf } from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindMajor } from "../lib/tailwind.ts";

const LIST = /^transition-\[(.+)\]$/;

const OWN_PROPERTY: [RegExp, string][] = [
  [/^scale-/, "scale"],
  [/^translate-/, "translate"],
  [/^rotate-(?![xyz]-)/, "rotate"],
];

const WRITES_TRANSFORM = /^(?:skew-|rotate-[xyz]-|transform-|\[transform:)/;

const TRANSFORMS = new Set(["transform", "scale", "translate", "rotate"]);

function sentence(items: string[], last: string) {
  return items.length > 1
    ? `${items.slice(0, -1).join(", ")} ${last} ${items.at(-1)}`
    : items.join("");
}

export const transitionCoversChange = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ file, options: { functions }, project: { root }, report }) => {
    let modern: boolean | undefined;
    const isModern = () =>
      (modern ??= (tailwindMajor(join(root, file)) ?? 0) >= 4);
    return classSites(functions, (strings, { attribute, tokens }) => {
      const changes = tokens.filter((token) => variantsOf(token).length > 0);
      for (const { node, text } of strings) {
        for (const token of tokensOf(text)) {
          const [, written = ""] = LIST.exec(utilityOf(token)) ?? [];
          const entries = written.split(",");
          if (!entries.includes("transform")) {
            continue;
          }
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
            (attribute?.parent !== undefined &&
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
