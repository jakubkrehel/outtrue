import { elementOf, nameOf, type Node, type Visitor } from "../lib/ast.ts";
import { attributeOf, hasSpread } from "../lib/elements.ts";
import { localsOf, sourceOf } from "../lib/imports.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const noThemeSwitchTransition = ratcheted({}, ({ report }): Visitor => {
  const providers = new Set<string>();
  return {
    ImportDeclaration(node: Node) {
      if (sourceOf(node) !== "next-themes") {
        return;
      }
      for (const local of localsOf(
        node,
        (specifier) => nameOf(specifier.imported) === "ThemeProvider",
      )) {
        providers.add(local);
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
});
