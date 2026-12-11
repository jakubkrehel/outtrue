import { elementOf, type Node, rootOf, type Visitor } from "../lib/ast.ts";
import { attributeOf, describe, hasSpread, MOTION } from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const whileDragNeedsDrag = ratcheted({}, ({ report }): Visitor => ({
  JSXOpeningElement(node: Node) {
    const element = elementOf(node);
    const whileDrag = attributeOf(node, "whileDrag");
    if (
      whileDrag &&
      element?.type === "JSXMemberExpression" &&
      MOTION.includes(rootOf(element) ?? "") &&
      !attributeOf(node, "drag") &&
      !attributeOf(node, "dragControls") &&
      !hasSpread(node)
    ) {
      report({
        message: `${describe(node)} has whileDrag and no drag prop, so it never runs. Add drag, or remove whileDrag.`,
        node: whileDrag,
      });
    }
  },
}));
