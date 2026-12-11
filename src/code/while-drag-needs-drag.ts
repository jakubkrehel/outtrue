import { type Node, type Visitor } from "../lib/ast.ts";
import { attributeOf, describe, hasSpread } from "../lib/elements.ts";
import { isMotionMember } from "../lib/motion.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const whileDragNeedsDrag = ratcheted({}, ({ report }): Visitor => ({
  JSXOpeningElement(node: Node) {
    const whileDrag = attributeOf(node, "whileDrag");
    if (
      whileDrag &&
      isMotionMember(node) &&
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
