import { type Node } from "../lib/ast.ts";
import { attributeOf, hasSpread, tagOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

export const ariaLabelNeedsRole = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => ({
    JSXOpeningElement(node: Node) {
      const tag = tagOf(node);
      if (
        (tag !== "div" && tag !== "span") ||
        hasSpread(node) ||
        attributeOf(node, "role")
      ) {
        return;
      }
      for (const name of ["aria-label", "aria-labelledby"]) {
        const attribute = attributeOf(node, name);
        if (attribute) {
          report({
            message: `${name} on a <${tag}> with no role is not announced, since a generic element takes no name. Add a role such as role="group", or use an element that has one.`,
            node: attribute,
          });
        }
      }
    },
  }),
);
