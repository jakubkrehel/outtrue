import {
  attributeName,
  lastName,
  nameOf,
  type Node,
  statementsOf,
} from "../lib/ast.ts";
import { expressionOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const FUNCTIONS = new Set(["ArrowFunctionExpression", "FunctionExpression"]);

function called(statement: Node, event: string) {
  const call =
    statement.type === "ExpressionStatement" ? statement.expression : statement;
  const callee = call?.type === "CallExpression" ? call.callee : undefined;
  return callee?.type === "MemberExpression" && nameOf(callee.object) === event
    ? lastName(callee)
    : null;
}

export const noPasteBlock = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => ({
    JSXAttribute(node: Node) {
      const handler = expressionOf(node);
      const event = nameOf(handler?.params?.[0]);
      if (
        attributeName(node) !== "onPaste" ||
        !handler ||
        !FUNCTIONS.has(handler.type) ||
        !event
      ) {
        return;
      }
      const calls = statementsOf(handler).map((statement) =>
        called(statement, event),
      );
      if (
        calls.includes("preventDefault") &&
        calls.every(
          (name) => name === "preventDefault" || name === "stopPropagation",
        )
      ) {
        report({
          message:
            "onPaste only calls preventDefault(), so nothing can be pasted here, which locks out password managers. Remove the handler.",
          node,
        });
      }
    },
  }),
);
