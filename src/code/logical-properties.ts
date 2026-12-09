import {
  CLASS_FUNCTIONS,
  classSites,
  tokenFix,
  tokensOf,
  variantOf,
  variantsOf,
} from "../lib/classes.ts";
import { ratcheted } from "../lib/ratchet.ts";

const SIDES: [RegExp, string, string][] = [
  [/^((?:scroll-)?[mp])l(?=-)/, "$1s", "left"],
  [/^((?:scroll-)?[mp])r(?=-)/, "$1e", "right"],
  [/^left(?=-)/, "start", "left"],
  [/^right(?=-)/, "end", "right"],
  [/^(text|float|clear)-left$/, "$1-start", "left"],
  [/^(text|float|clear)-right$/, "$1-end", "right"],
  [/^border-l(?=-|$)/, "border-s", "left"],
  [/^border-r(?=-|$)/, "border-e", "right"],
  [/^rounded-tl(?=-|$)/, "rounded-ss", "top left"],
  [/^rounded-tr(?=-|$)/, "rounded-se", "top right"],
  [/^rounded-bl(?=-|$)/, "rounded-es", "bottom left"],
  [/^rounded-br(?=-|$)/, "rounded-ee", "bottom right"],
  [/^rounded-l(?=-|$)/, "rounded-s", "left"],
  [/^rounded-r(?=-|$)/, "rounded-e", "right"],
];

const DIRECTED = new Set(["ltr", "rtl"]);

const PHYSICAL = /^(?:left|right)-(?:1\/2|\[50%\])$|safe-area/;

function logical(token: string) {
  const variant = variantOf(token);
  const [, lead = "", utility = "", important = ""] =
    /^(!?-?)(.*?)(!?)$/.exec(token.slice(variant.length)) ?? [];
  if (
    variantsOf(token).some((name) => DIRECTED.has(name)) ||
    PHYSICAL.test(utility)
  ) {
    return null;
  }
  for (const [pattern, written, side] of SIDES) {
    if (pattern.test(utility)) {
      return {
        fixed: `${variant}${lead}${utility.replace(pattern, written)}${important}`,
        side,
      };
    }
  }
  return null;
}

export const logicalProperties = ratcheted<{ functions?: string[] }>(
  { functions: { items: { type: "string" }, type: "array" } },
  (_file, { functions = CLASS_FUNCTIONS }, report) =>
    classSites(functions, (strings) => {
      for (const string of strings) {
        for (const token of tokensOf(string.text)) {
          const found = logical(token);
          if (found) {
            report({
              fix: tokenFix(string, { [token]: found.fixed }),
              message: `${token} is the ${found.side} side in every language, so it lands on the wrong side in a right-to-left layout. Write ${found.fixed}.`,
              node: string.node,
            });
          }
        }
      }
    }),
);
