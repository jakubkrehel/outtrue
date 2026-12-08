import { type Node } from "../lib/ast.ts";
import { attributeOf, describe, hasSpread } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

export const whileDragNeedsDrag = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => ({
    JSXOpeningElement(node: Node) {
      const whileDrag = attributeOf(node, "whileDrag");
      if (whileDrag && !attributeOf(node, "drag") && !hasSpread(node)) {
        report({
          message: `${describe(node)} has whileDrag and no drag prop, so it never runs. Add drag, or remove whileDrag.`,
          node: whileDrag,
        });
      }
    },
  }),
);
