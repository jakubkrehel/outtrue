import { elementName, elementOf, type Node, type Visitor } from "../lib/ast.ts";
import {
  attributeOf,
  hasSpread,
  isMerged,
  isNamed,
  textOf,
  hostTag,
} from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const dialogNeedsName = ratcheted(
  {},
  ({ report }): Visitor => ({
    JSXOpeningElement(node: Node) {
      const element = elementOf(node);
      const tag = hostTag(node);
      const role = textOf(attributeOf(node, "role"));
      const dialog = role === "dialog" || role === "alertdialog";
      if (
        !tag ||
        !(dialog || (tag === "dialog" && !attributeOf(node, "role"))) ||
        hasSpread(node) ||
        isNamed(node) ||
        isMerged(node)
      ) {
        return;
      }
      const name = elementName(element);
      const written = dialog ? `<${name} role="${role}">` : `<${name}>`;
      report({
        message: `${written} has no name, so a screen reader announces only "dialog". Add aria-labelledby with the id of its heading, or aria-label.`,
        node,
      });
    },
  }),
  "elements",
);
