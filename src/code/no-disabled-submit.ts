import { lastName, type Node } from "../lib/ast.ts";
import { attributeOf, expressionOf, textOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const VALID = /^(?:is)?(?:valid|dirty)$/i;

const INVALID = /^(?:is)?(?:invalid|pristine)$/i;

function waitsForValidity(node: Node | undefined): boolean {
  if (node?.type === "LogicalExpression") {
    return (
      node.operator === "||" &&
      (waitsForValidity(node.left) || waitsForValidity(node.right))
    );
  }
  return node?.type === "UnaryExpression" && node.operator === "!"
    ? VALID.test(lastName(node.argument) ?? "")
    : INVALID.test(lastName(node) ?? "");
}

export const noDisabledSubmit = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report, _project, source): Visitor => ({
    JSXOpeningElement(node: Node) {
      const disabled = attributeOf(node, "disabled");
      const held = expressionOf(disabled);
      if (
        !disabled ||
        !held ||
        textOf(attributeOf(node, "type")) !== "submit" ||
        !waitsForValidity(held)
      ) {
        return;
      }
      report({
        message: `disabled={${source.getText(held)}} keeps the submit button off until the form is valid, with nothing saying what is missing, and a disabled button can't be focused. Leave it enabled and show the errors on submit.`,
        node: disabled,
      });
    },
  }),
);
