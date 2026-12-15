import {
  CLASS_FUNCTIONS,
  classSites,
  tokensOf,
  variantOf,
} from "../lib/classes.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

// Shiki writes each token's color inline, and its dual-theme docs switch themes with !important.
const SHIKI = /--shiki-/;

export const noImportant = ratcheted(
  { allow: list([]), functions: list(CLASS_FUNCTIONS) },
  ({ options: { allow, functions }, report }) => {
    const allowed = allow.map((pattern) => new RegExp(pattern));
    return classSites(functions, (strings) => {
      for (const { node, text } of strings) {
        for (const token of tokensOf(text)) {
          const utility = token.slice(variantOf(token).length);
          if (
            (utility.startsWith("!") || utility.endsWith("!")) &&
            !SHIKI.test(utility) &&
            !allowed.some((pattern) => pattern.test(utility))
          ) {
            report({
              message: `${token} forces a style with !important. Change the class it is fighting, or add a variant to the component.`,
              node,
            });
          }
        }
      }
    });
  },
  "classes",
);
