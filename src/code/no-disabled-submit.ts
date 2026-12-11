import { cookedOf, lastName, type Node, type Visitor } from "../lib/ast.ts";
import { attributeOf, expressionOf, isOn, textOf } from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

const VALID = /^(?:is)?valid$/i;

const INVALID = /^(?:is)?invalid$/i;

const APPEARANCE = [
  "appearance",
  "color",
  "colorPalette",
  "colorScheme",
  "intent",
  "kind",
  "severity",
  "tone",
  "variant",
];

const DESTRUCTIVE = /destructive|danger|critical|negative|^(?:error|red)$/i;

const FLAGS = ["danger", "destructive"];

function literals(node: Node | undefined): string[] {
  switch (node?.type) {
    case "Literal": {
      return typeof node.value === "string" ? [node.value] : [];
    }
    case "TemplateLiteral": {
      return (node.quasis ?? []).map((quasi) => cookedOf(quasi) ?? "");
    }
    case "ConditionalExpression": {
      return [...literals(node.consequent), ...literals(node.alternate)];
    }
    case "LogicalExpression": {
      return [...literals(node.left), ...literals(node.right)];
    }
    default: {
      return [];
    }
  }
}

function isDestructive(opening: Node) {
  return (
    FLAGS.some((name) => isOn(attributeOf(opening, name))) ||
    APPEARANCE.some((name) =>
      literals(expressionOf(attributeOf(opening, name))).some((value) =>
        DESTRUCTIVE.test(value),
      ),
    )
  );
}

function validityOf(node: Node | undefined): Node | undefined {
  if (node?.type === "LogicalExpression") {
    return node.operator === "||"
      ? (validityOf(node.left) ?? validityOf(node.right))
      : undefined;
  }
  const waits =
    node?.type === "UnaryExpression" && node.operator === "!"
      ? VALID.test(lastName(node.argument) ?? "")
      : INVALID.test(lastName(node) ?? "");
  return waits ? node : undefined;
}

export const noDisabledSubmit = ratcheted(
  {},
  ({ report, source }): Visitor => ({
    JSXOpeningElement(node: Node) {
      const disabled = attributeOf(node, "disabled");
      const held = expressionOf(disabled);
      const waiting = validityOf(held);
      if (
        !disabled ||
        !waiting ||
        textOf(attributeOf(node, "type")) !== "submit" ||
        isDestructive(node)
      ) {
        return;
      }
      const text = source.getText(waiting);
      report({
        message:
          waiting === held
            ? `disabled={${text}} keeps the submit button off until the form is valid, with nothing saying what is missing, and a disabled button can't be focused. Leave it enabled and show the errors on submit.`
            : `${text} in disabled keeps the submit button off until the form is valid, with nothing saying what is missing, and a disabled button can't be focused. Remove ${text} from disabled and show the errors on submit.`,
        node: disabled,
      });
    },
  }),
);
