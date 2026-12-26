import { attributeName, type Node, type Visitor } from "../lib/ast.ts";
import { attributeOf, hasSpreadAfter, tagOf, textOf } from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

const CODES = new Set([
  "cc-csc",
  "cc-exp",
  "cc-number",
  "one-time-code",
  "postal-code",
  "tel",
]);

export const noNumberInputForCodes = ratcheted({}, ({ report }): Visitor => ({
  JSXOpeningElement(node: Node) {
    const type = attributeOf(node, "type");
    const autoComplete =
      attributeOf(node, "autoComplete") ?? attributeOf(node, "autocomplete");
    const filled = textOf(autoComplete) ?? "";
    const field = filled
      .toLowerCase()
      .split(/\s+/)
      .find((token) => CODES.has(token));
    if (
      tagOf(node) !== "input" ||
      !type ||
      !autoComplete ||
      hasSpreadAfter(type) ||
      hasSpreadAfter(autoComplete) ||
      textOf(type) !== "number" ||
      !field
    ) {
      return;
    }
    const name = attributeName(autoComplete) ?? "autoComplete";
    const keyboard = name === "autocomplete" ? "inputmode" : "inputMode";
    const fix =
      field === "tel"
        ? 'type="tel"'
        : attributeOf(node, "inputMode") || attributeOf(node, "inputmode")
          ? 'type="text"'
          : `type="text" ${keyboard}="numeric"`;
    report({
      message: `type="number" on an ${name}="${filled}" field adds a spinner, changes the value on scroll and drops a leading zero. Write ${fix}.`,
      node: type,
    });
  },
}));
