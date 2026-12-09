import { type Node, type Visitor } from "../lib/ast.ts";
import {
  attributeOf,
  hasSpread,
  isNamed,
  tagOf,
  textOf,
} from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const dialogNeedsName = ratcheted({}, ({ report }): Visitor => ({
  JSXOpeningElement(node: Node) {
    const tag = tagOf(node);
    const role = textOf(attributeOf(node, "role"));
    const dialog = role === "dialog" || role === "alertdialog";
    if (
      !tag ||
      !(dialog || (tag === "dialog" && !attributeOf(node, "role"))) ||
      hasSpread(node) ||
      isNamed(node)
    ) {
      return;
    }
    const written = dialog ? `<${tag} role="${role}">` : "<dialog>";
    report({
      message: `${written} has no name, so a screen reader announces only "dialog". Add aria-labelledby with the id of its heading, or aria-label.`,
      node,
    });
  },
}));
