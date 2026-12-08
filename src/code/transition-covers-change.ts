import {
  CLASS_FUNCTIONS,
  classSites,
  tokensOf,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import { ratcheted } from "../lib/ratchet.ts";

const LIST = /^transition-\[(.+)\]$/;

const OWN_PROPERTY: [RegExp, string][] = [
  [/^scale-/, "scale"],
  [/^translate-/, "translate"],
  [/^rotate-(?![xyz]-)/, "rotate"],
];

export const transitionCoversChange = ratcheted<{ functions?: string[] }>(
  { functions: { items: { type: "string" }, type: "array" } },
  (_file, { functions = CLASS_FUNCTIONS }, report) =>
    classSites(functions, (strings) => {
      const tokens = strings.flatMap(({ text }) => tokensOf(text));
      for (const { node, text } of strings) {
        for (const token of tokensOf(text)) {
          const [, list = ""] = LIST.exec(utilityOf(token)) ?? [];
          const entries = list.split(",");
          if (!entries.includes("transform")) {
            continue;
          }
          for (const [pattern, property] of OWN_PROPERTY) {
            const changed = tokens.find(
              (other) =>
                variantsOf(other).length > 0 && pattern.test(utilityOf(other)),
            );
            if (changed && !entries.includes(property)) {
              report({
                message: `${token} does not cover ${changed}, since Tailwind 4 writes ${property} as its own property and not as a transform, so the change is instant. Write ${token.replace("transform", property)}, or transition-transform, which covers both.`,
                node,
              });
            }
          }
        }
      }
    }),
);
