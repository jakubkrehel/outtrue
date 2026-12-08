import { type Node } from "../lib/ast.ts";
import { attributeOf, hasSpread, tagOf, textOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

export const fontPreloadCrossorigin = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => ({
    JSXOpeningElement(node: Node) {
      if (
        tagOf(node) !== "link" ||
        textOf(attributeOf(node, "rel")) !== "preload" ||
        textOf(attributeOf(node, "as")) !== "font" ||
        hasSpread(node) ||
        attributeOf(node, "crossOrigin")
      ) {
        return;
      }
      report({
        message:
          'A font preload with no crossOrigin is downloaded twice, since the browser always requests fonts in CORS mode. Add crossOrigin="anonymous".',
        node,
      });
    },
  }),
);
