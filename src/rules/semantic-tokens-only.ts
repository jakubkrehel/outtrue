import { type Node, type Visitor } from "../lib/ast.ts";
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
import { isFrom, STATIC_RENDERERS } from "../lib/imports.ts";
import { folders, list, map } from "../lib/options.ts";
import { isUnder } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

const MODIFIED = /^([^/]*)(.*)$/;

export const semanticTokensOnly = ratcheted(
  {
    exempt: list(STATIC_RENDERERS),
    functions: list(CLASS_FUNCTIONS),
    primitives: folders("design-system"),
    scales: list(PALETTE),
    suggest: map({}),
  },
  ({
    file,
    options: { exempt, functions, primitives, scales, suggest },
    report,
  }): Visitor => {
    if (isUnder(file, primitives)) {
      return {};
    }
    const raw = new RegExp(
      `^(?:${COLOR_ROOTS})-(?:${scales.join("|")})-\\d{1,4}(?:/.+)?$`,
    );
    let exempted = false;
    const sites = classSites(functions, (strings) => {
      if (exempted) {
        return;
      }
      for (const string of strings) {
        const { node } = string;
        for (const token of tokensOf(string.text)) {
          const utility = utilityOf(token);
          if (!raw.test(utility)) {
            continue;
          }
          const [, name = ""] = MODIFIED.exec(utility) ?? [];
          const replacement = suggest[name];
          const variant = variantOf(token);
          const suggested =
            replacement &&
            `${variant}${token.slice(variant.length).replace(name, replacement)}`;
          report({
            fix: suggested
              ? tokenFix(string, { [token]: suggested })
              : undefined,
            message: suggested
              ? `${token} uses a raw token. Use the variable, ${suggested}.`
              : `${token} uses a raw token, which says nothing about when to use it. Use the semantic variable for this role, or add one.`,
            node,
          });
        }
      }
    });
    return {
      ...sites,
      ImportDeclaration(node: Node) {
        if (isFrom(String(node.source?.value), exempt)) {
          exempted = true;
        }
      },
    };
  },
  "classes",
);
