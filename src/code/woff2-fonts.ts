import { nameOf, type Node, valueNode } from "../lib/ast.ts";
import { keyOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const UNCOMPRESSED = /[^/]+\.(?:otf|ttf)$/;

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

export const woff2Fonts = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => {
    const loaders = new Set<string>();
    return {
      CallExpression(node: Node) {
        const [options] = node.arguments ?? [];
        if (
          !loaders.has(nameOf(node.callee) ?? "") ||
          options?.type !== "ObjectExpression"
        ) {
          return;
        }
        for (const source of sources(options)) {
          const [file] = UNCOMPRESSED.exec(String(source.value)) ?? [];
          if (file) {
            report({
              message: `${file} is not compressed. Convert it to .woff2, which every current browser reads, and load that file.`,
              node: source,
            });
          }
        }
      },
      ImportDeclaration(node: Node) {
        if (node.source?.value !== "next/font/local") {
          return;
        }
        for (const specifier of node.specifiers ?? []) {
          const local = nameOf(specifier.local);
          if (local && specifier.type === "ImportDefaultSpecifier") {
            loaders.add(local);
          }
        }
      },
    };
  },
);
