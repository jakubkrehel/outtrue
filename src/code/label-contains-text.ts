import { type Node } from "../lib/ast.ts";
import { attributeOf, tagOf, textOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

function written(element: Node) {
  const parts: string[] = [];
  for (const child of element.children ?? []) {
    const held =
      child.type === "JSXExpressionContainer" ? child.expression : child;
    if (
      (held?.type !== "JSXText" && held?.type !== "Literal") ||
      typeof held.value !== "string"
    ) {
      return null;
    }
    parts.push(held.value);
  }
  return parts.join("");
}

function plain(text: string) {
  return text
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export const labelContainsText = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => ({
    JSXElement(node: Node) {
      const opening = node.openingElement;
      const tag = opening ? tagOf(opening) : null;
      const attribute = opening && attributeOf(opening, "aria-label");
      const label = textOf(attribute);
      const text = (written(node) ?? "").replaceAll(/\s+/g, " ").trim();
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
  }),
);
