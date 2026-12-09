import { elementName, elementOf, type Node, type Visitor } from "../lib/ast.ts";
import { attributeOf, isOn } from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const noLayoutIdEnterExit = ratcheted({}, ({ report }): Visitor => ({
  JSXOpeningElement(node: Node) {
    if (!attributeOf(node, "layoutId")) {
      return;
    }
    for (const name of ["initial", "exit"]) {
      const attribute = attributeOf(node, name);
      if (attribute && isOn(attribute)) {
        report({
          message: `<${elementName(elementOf(node))}> has layoutId and ${name}. A shared element animates from the one it replaces, and ${name} runs over that animation. Remove ${name}.`,
          node: attribute,
        });
      }
    }
  },
}));
