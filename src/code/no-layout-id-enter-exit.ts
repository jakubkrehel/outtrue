import { elementName, elementOf, type Node } from "../lib/ast.ts";
import { attributeOf, expressionOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

export const noLayoutIdEnterExit = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => ({
    JSXOpeningElement(node: Node) {
      if (!attributeOf(node, "layoutId")) {
        return;
      }
      for (const name of ["initial", "exit"]) {
        const attribute = attributeOf(node, name);
        const held = expressionOf(attribute);
        if (attribute && !(held?.type === "Literal" && held.value === false)) {
          report({
            message: `<${elementName(elementOf(node))}> has layoutId and ${name}. A shared element animates from the one it replaces, and ${name} runs over that animation. Remove ${name}.`,
            node: attribute,
          });
        }
      }
    },
  }),
);
