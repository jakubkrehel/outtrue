import { type Node } from "../lib/ast.ts";
import { attributeOf, tagOf, textOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

export const stableLiveRegion = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => ({
    JSXElement(node: Node) {
      const opening = node.openingElement;
      const holder = node.parent;
      const mounted =
        (holder?.type === "LogicalExpression" &&
          holder.operator === "&&" &&
          holder.right === node) ||
        (holder?.type === "ConditionalExpression" &&
          (holder.consequent === node || holder.alternate === node));
      if (!opening || !tagOf(opening) || !mounted) {
        return;
      }
      let region = "";
      if (textOf(attributeOf(opening, "role")) === "status") {
        region = 'role="status"';
      } else if (textOf(attributeOf(opening, "aria-live")) === "polite") {
        region = 'aria-live="polite"';
      }
      if (region) {
        report({
          message: `This ${region} region is mounted together with its text, and a screen reader announces a polite region only when the text changes inside one that is already there. Render the region always and put the condition inside it.`,
          node: opening,
        });
      }
    },
  }),
);
