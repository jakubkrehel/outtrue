import { elementName, elementOf, type Node } from "../lib/ast.ts";
import { attributeOf, describe, hasSpread } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

export const keyedPresenceChildren = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => ({
    ConditionalExpression(node: Node) {
      const presence = node.parent?.parent?.openingElement;
      const branches = [node.consequent, node.alternate].map(
        (branch) => branch?.openingElement,
      );
      if (
        node.parent?.type !== "JSXExpressionContainer" ||
        !presence ||
        elementName(elementOf(presence)) !== "AnimatePresence" ||
        branches.some(
          (branch) => !branch || branch.parent?.type !== "JSXElement",
        )
      ) {
        return;
      }
      for (const branch of branches) {
        if (branch && !attributeOf(branch, "key") && !hasSpread(branch)) {
          report({
            message: `${describe(branch)} is one branch of a ternary in <AnimatePresence> and has no key, so AnimatePresence sees one child that never leaves and skips the exit. Add a key that differs from the other branch.`,
            node: branch,
          });
        }
      }
    },
  }),
);
