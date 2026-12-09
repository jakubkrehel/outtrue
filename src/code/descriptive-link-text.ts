import { elementName, elementOf, type Node, type Visitor } from "../lib/ast.ts";
import { hasSpread, isNamed, writtenText } from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { plain } from "../lib/text.ts";

export const descriptiveLinkText = ratcheted(
  {
    links: list(["a", "Link"]),
    texts: list(["click here", "here", "learn more", "more", "read more"]),
  },
  ({ options: { links, texts }, report }): Visitor => ({
    JSXElement(node: Node) {
      const opening = node.openingElement;
      const text = writtenText(node) ?? "";
      if (
        !opening ||
        !links.includes(elementName(elementOf(opening))) ||
        !texts.includes(plain(text)) ||
        hasSpread(opening) ||
        isNamed(opening)
      ) {
        return;
      }
      report({
        message: `A link that reads "${text}" says nothing about where it goes, and screen-reader users move through a list of the page's links. Name the destination, such as "Read the billing docs".`,
        node: opening,
      });
    },
  }),
);
