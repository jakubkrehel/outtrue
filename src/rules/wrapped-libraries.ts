import { type Node, type Visitor } from "../lib/ast.ts";
import { isFrom, isTypeOnly, sourceOf } from "../lib/imports.ts";
import { folders, list } from "../lib/options.ts";
import { isUnder } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const wrappedLibraries = ratcheted(
  {
    libraries: list([
      "@base-ui/react",
      "@base-ui-components/react",
      "@radix-ui/",
      "radix-ui",
      "@headlessui/react",
      "@ark-ui/react",
      "react-aria-components",
    ]),
    primitives: folders("design-system"),
  },
  ({ file, options: { libraries, primitives }, report }): Visitor => {
    if (isUnder(file, primitives)) {
      return {};
    }
    const visit = (node: Node) => {
      const source = sourceOf(node);
      if (source !== null && !isTypeOnly(node) && isFrom(source, libraries)) {
        report({
          message: `${source} is a library the design system wraps. Import the primitive from ${primitives[0]}, or add one there.`,
          node: node.source ?? node,
        });
      }
    };
    return { ImportDeclaration: visit, ImportExpression: visit };
  },
);
