import { elementName, elementOf, type Node } from "../lib/ast.ts";
import { attributeOf, hasSpread, writtenText } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const NAMES = ["aria-label", "aria-labelledby", "title"];

export const descriptiveLinkText = ratcheted<{
  links?: string[];
  texts?: string[];
}>(
  {
    links: { items: { type: "string" }, type: "array" },
    texts: { items: { type: "string" }, type: "array" },
  },
  (
    _file,
    {
      links = ["a", "Link"],
      texts = ["click here", "here", "learn more", "more", "read more"],
    },
    report,
  ): Visitor => ({
    JSXElement(node: Node) {
      const opening = node.openingElement;
      const text = writtenText(node) ?? "";
      const plain = text
        .toLowerCase()
        .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
      if (
        !opening ||
        !links.includes(elementName(elementOf(opening))) ||
        !texts.includes(plain) ||
        hasSpread(opening) ||
        NAMES.some((name) => attributeOf(opening, name))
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
