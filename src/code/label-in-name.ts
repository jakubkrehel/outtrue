import { type Node, type Visitor } from "../lib/ast.ts";
import {
  attributeOf,
  hasSpread,
  textOf,
  writtenText,
  hostTag,
} from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { plain } from "../lib/text.ts";

const squashed = (text: string) =>
  plain(text.normalize("NFD")).replaceAll(" ", "");

export const labelInName = ratcheted({}, ({ report }): Visitor => ({
  JSXElement(node: Node) {
    const opening = node.openingElement;
    if (!opening) {
      return;
    }
    const tag = hostTag(opening);
    const attribute = attributeOf(opening, "aria-label");
    const label = textOf(attribute);
    const text = writtenText(node) ?? "";
    if (
      !attribute ||
      (tag !== "button" && tag !== "a") ||
      label === null ||
      label.trim() === "" ||
      attributeOf(opening, "aria-labelledby") ||
      hasSpread(opening) ||
      !/\p{L}{2}/u.test(text) ||
      squashed(label).includes(squashed(text))
    ) {
      return;
    }
    report({
      message: `aria-label="${label}" replaces the visible text "${text}", so someone using voice control can't say what they see. Start the label with "${text}", or remove it.`,
      node: attribute,
    });
  },
}));
