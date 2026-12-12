import { nameOf, type Node, valueNode, type Visitor } from "../lib/ast.ts";
import { isShadowed } from "../lib/bindings.ts";
import { keyOf } from "../lib/elements.ts";
import { isDefault, localsOf, sourceOf } from "../lib/imports.ts";
import { ratcheted } from "../lib/ratchet.ts";

const FONT = /[^/]+\.(otf|ttf|woff)$/;

function sources(node: Node | undefined): Node[] {
  if (node?.type === "ArrayExpression") {
    return (node.elements ?? []).flatMap((entry) =>
      sources(entry ?? undefined),
    );
  }
  if (node?.type === "ObjectExpression") {
    return (node.properties ?? []).flatMap((property) =>
      keyOf(property) === "path" || keyOf(property) === "src"
        ? sources(valueNode(property))
        : [],
    );
  }
  return node?.type === "Literal" ? [node] : [];
}

export const woff2Fonts = ratcheted({}, ({ isTest, report }): Visitor => {
  if (isTest) {
    return {};
  }
  const loaders = new Set<string>();
  return {
    CallExpression(node: Node) {
      const [options] = node.arguments ?? [];
      if (
        node.callee?.type !== "Identifier" ||
        !loaders.has(nameOf(node.callee) ?? "") ||
        isShadowed(node.callee) ||
        options?.type !== "ObjectExpression"
      ) {
        return;
      }
      for (const source of sources(options)) {
        const [font, format] = FONT.exec(String(source.value)) ?? [];
        if (font) {
          report({
            message:
              format === "woff"
                ? `${font} is larger than the same font as .woff2, which every current browser reads. Convert it to .woff2 and load that file.`
                : `${font} is not compressed. Convert it to .woff2, which every current browser reads, and load that file.`,
            node: source,
          });
        }
      }
    },
    ImportDeclaration(node: Node) {
      if (sourceOf(node) === "next/font/local") {
        for (const local of localsOf(node, isDefault)) {
          loaders.add(local);
        }
      }
    },
  };
});
