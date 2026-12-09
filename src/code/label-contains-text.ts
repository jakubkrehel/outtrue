import { type Node, type Visitor } from "../lib/ast.ts";
import { attributeOf, tagOf, textOf, writtenText } from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { plain } from "../lib/text.ts";

export const labelContainsText = ratcheted({}, ({ report }): Visitor => ({
  JSXElement(node: Node) {
    const opening = node.openingElement;
    const tag = opening ? tagOf(opening) : null;
    const attribute = opening && attributeOf(opening, "aria-label");
    const label = textOf(attribute);
    const text = writtenText(node) ?? "";
    if (
      !attribute ||
      (tag !== "button" && tag !== "a") ||
      label === null ||
      !/\p{L}{2}/u.test(text) ||
      plain(label).includes(plain(text))
    ) {
      return;
    }
    report({
      message: `aria-label="${label}" replaces the visible text "${text}", so someone using voice control can't say what they see. Start the label with "${text}", or remove it.`,
      node: attribute,
    });
  },
}));
