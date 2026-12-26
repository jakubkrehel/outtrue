import { join } from "node:path";

import { type Node, type Visitor } from "../lib/ast.ts";
import {
  classSites,
  COLOR_ROOTS,
  paletteScales,
  tokenFix,
  tokensOf,
  utilityOf,
  variantOf,
} from "../lib/classes.ts";
import { importsFrom, STATIC_RENDERERS } from "../lib/imports.ts";
import { folders, list, map } from "../lib/options.ts";
import { isUnder } from "../lib/paths.ts";
import { tailwindVersion } from "../lib/tailwind.ts";
import { markupRule } from "../lib/template.ts";

const RAW = new RegExp(`^(?:${COLOR_ROOTS})-(.+?)-\\d{1,4}(?:/.+)?$`);

export const semanticTokensOnly = markupRule(
  {
    exempt: list(STATIC_RENDERERS),
    functions: list(),
    primitives: folders("design-system"),
    scales: list(),
    suggest: map({}),
  },
  ({
    file,
    options: { exempt, functions, primitives, scales, suggest },
    project,
    report,
  }): Visitor => {
    if (isUnder(file, primitives)) {
      return {};
    }
    const palette = new Set(
      scales ?? paletteScales(tailwindVersion(join(project.root, file))),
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
          const scale = RAW.exec(utility)?.[1];
          if (!scale || !palette.has(scale)) {
            continue;
          }
          const name = utility.replace(/\/.*/, "");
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
      Program(program: Node) {
        exempted = importsFrom(program, exempt);
      },
    };
  },
);
