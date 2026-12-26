import { isShadowed } from "../lib/bindings.ts";
import { elementOf, nameOf, type Node } from "../lib/ast.ts";
import { attributeOf, hasSpread, textOf } from "../lib/elements.ts";
import { localsOf, sourceOf } from "../lib/imports.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const noThemeSwitchTransition = ratcheted({}, ({ isTest, report }) => {
  const providers = new Set<string>();
  return {
    ImportDeclaration(node: Node) {
      if (sourceOf(node) !== "next-themes" || isTest) {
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
      const element = elementOf(node);
      const name = nameOf(element) ?? "";
      if (
        providers.has(name) &&
        element &&
        !isShadowed(element) &&
        !hasSpread(node) &&
        !attributeOf(node, "disableTransitionOnChange") &&
        textOf(attributeOf(node, "forcedTheme")) === null
      ) {
        report({
          message: `<${name}> lets every transition run when the theme changes, so each color fades at its own speed. Add disableTransitionOnChange.`,
          node,
        });
      }
    },
  };
});
