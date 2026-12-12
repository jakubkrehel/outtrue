import { type Node, type Visitor } from "../lib/ast.ts";
import { attributeOf, hasSpread, tagOf, textOf } from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const fontPreloadCrossorigin = ratcheted(
  {},
  ({ isTest, report }): Visitor => {
    if (isTest) {
      return {};
    }
    return {
      JSXOpeningElement(node: Node) {
        if (
          tagOf(node) !== "link" ||
          textOf(attributeOf(node, "rel")) !== "preload" ||
          textOf(attributeOf(node, "as")) !== "font" ||
          hasSpread(node) ||
          attributeOf(node, "crossOrigin") ||
          attributeOf(node, "crossorigin")
        ) {
          return;
        }
        report({
          message:
            'A font preload with no crossOrigin is downloaded twice, since the browser always requests fonts in CORS mode. Add crossOrigin="anonymous".',
          node,
        });
      },
    };
  },
);
