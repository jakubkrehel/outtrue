import { type Node } from "../lib/ast.ts";
import { attributeOf, tagOf, textOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const CODES = new Set([
  "cc-csc",
  "cc-exp",
  "cc-number",
  "one-time-code",
  "postal-code",
  "tel",
]);

export const noNumberInputForCodes = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => ({
    JSXOpeningElement(node: Node) {
      const type = attributeOf(node, "type");
      const filled = textOf(attributeOf(node, "autoComplete")) ?? "";
      if (
        tagOf(node) !== "input" ||
        !type ||
        textOf(type) !== "number" ||
        !CODES.has(filled)
      ) {
        return;
      }
      report({
        message: `type="number" on an autoComplete="${filled}" field adds a spinner, changes the value on scroll and drops a leading zero. Write type="text" inputMode="numeric".`,
        node: type,
      });
    },
  }),
);
