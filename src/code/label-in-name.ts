import { type Node, type Visitor } from "../lib/ast.ts";
import { attributeOf, hasSpread, textOf, hostTag } from "../lib/elements.ts";
import { CLASS_FUNCTIONS } from "../lib/classes.ts";
import { altersOwnText, EDGE, textWithin } from "../lib/label.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { plain } from "../lib/text.ts";

const squashed = (text: string) =>
  plain(text.normalize("NFD")).replaceAll(" ", "");

export const labelInName = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ report, options: { functions } }): Visitor => ({
    JSXElement(node: Node) {
      const opening = node.openingElement;
      if (!opening) {
        return;
      }
      const tag = hostTag(opening);
      const attribute = attributeOf(opening, "aria-label");
      const label = textOf(attribute);
      if (
        !attribute ||
        (tag !== "button" && tag !== "a") ||
        label === null ||
        label.trim() === "" ||
        attributeOf(opening, "aria-labelledby") ||
        hasSpread(opening) ||
        altersOwnText(opening, functions)
      ) {
        return;
      }
      const text = textWithin(node, functions)
        ?.replaceAll(EDGE, " ")
        .replaceAll(/\s+/g, " ")
        .trim();
      if (
        !text ||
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
  }),
);
