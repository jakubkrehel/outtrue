import { elementOf, nameOf, type Node } from "../lib/ast.ts";
import { attributeOf, hasSpread } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

export const noThemeSwitchTransition = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => {
    const providers = new Set<string>();
    return {
      ImportDeclaration(node: Node) {
        if (node.source?.value !== "next-themes") {
          return;
        }
        for (const specifier of node.specifiers ?? []) {
          const local = nameOf(specifier.local);
          if (local && nameOf(specifier.imported) === "ThemeProvider") {
            providers.add(local);
          }
        }
      },
      JSXOpeningElement(node: Node) {
        const name = nameOf(elementOf(node)) ?? "";
        if (
          providers.has(name) &&
          !hasSpread(node) &&
          !attributeOf(node, "disableTransitionOnChange")
        ) {
          report({
            message: `<${name}> lets every transition run when the theme changes, so each color fades at its own speed. Add disableTransitionOnChange.`,
            node,
          });
        }
      },
    };
  },
);
