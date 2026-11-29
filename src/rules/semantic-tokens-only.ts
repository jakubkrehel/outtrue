import {
  CLASS_FUNCTIONS,
  classSites,
  COLOR_ROOTS,
  PALETTE,
  tokenFix,
  tokensOf,
  utilityOf,
  variantOf,
} from "../lib/classes.ts";
import { isUnder } from "../lib/paths.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

export const semanticTokensOnly = ratcheted<{
  functions?: string[];
  primitives?: string[];
  scales?: string[];
  suggest?: Record<string, string>;
}>(
  {
    functions: { items: { type: "string" }, type: "array" },
    primitives: { items: { type: "string" }, type: "array" },
    scales: { items: { type: "string" }, type: "array" },
    suggest: { additionalProperties: { type: "string" }, type: "object" },
  },
  (
    file,
    {
      functions = CLASS_FUNCTIONS,
      primitives: configured,
      scales = PALETTE,
      suggest = {},
    },
    report,
    { designSystem },
  ): Visitor => {
    const primitives = configured ?? [designSystem];
    if (isUnder(file, primitives)) {
      return {};
    }
    const raw = new RegExp(
      `^(?:${COLOR_ROOTS})-(?:${scales.join("|")})-\\d{1,4}(?:/.+)?$`,
    );
    return classSites(functions, (strings) => {
      for (const string of strings) {
        const { node } = string;
        for (const token of tokensOf(string.text)) {
          const utility = utilityOf(token);
          if (!raw.test(utility)) {
            continue;
          }
          const slash = `${utility}/`.indexOf("/");
          const name = utility.slice(0, slash);
          const modifier = utility.slice(slash);
          const replacement = suggest[name];
          const variant = variantOf(token);
          report({
            fix:
              replacement && token === `${variant}${utility}`
                ? tokenFix(string, {
                    [token]: `${variant}${replacement}${modifier}`,
                  })
                : undefined,
            message: replacement
              ? `${token} uses a raw token. Use the variable, ${variant}${replacement}.`
              : `${token} uses a raw token, which says nothing about when to use it. Use the semantic variable for this role, or add one.`,
            node,
          });
        }
      }
    });
  },
);
