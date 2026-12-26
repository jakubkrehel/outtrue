import {
  attributeName,
  FUNCTIONS,
  lastName,
  nameOf,
  type Node,
  statementsOf,
  type Visitor,
} from "../lib/ast.ts";
import {
  attributeOf,
  expressionOf,
  hasSpreadAfter,
  holders,
} from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

function handledElsewhere(opening: Node | undefined) {
  return (
    opening !== undefined &&
    (attributeOf(opening, "onPasteCapture") !== undefined ||
      holders(opening).some(
        (holder) =>
          attributeOf(holder, "onPaste") ||
          attributeOf(holder, "onPasteCapture"),
      ))
  );
}

function called(statement: Node, event: string) {
  const call =
    statement.type === "ExpressionStatement" ? statement.expression : statement;
  const callee = call?.type === "CallExpression" ? call.callee : undefined;
  return callee?.type === "MemberExpression" && nameOf(callee.object) === event
    ? lastName(callee)
    : null;
}

const LISTENED =
  /\b(?:addEventListener|on|once|addListener|listen|useEventListener)\s*\(\s*(["'`])paste\1/;

export const noPasteBlock = ratcheted({}, ({ report, source }): Visitor => {
  let listened: boolean | undefined;
  return {
    JSXAttribute(node: Node) {
      const handler = expressionOf(node);
      const event = nameOf(handler?.params?.[0]);
      if (
        attributeName(node) !== "onPaste" ||
        !handler ||
        !FUNCTIONS.has(handler.type) ||
        !event ||
        hasSpreadAfter(node) ||
        handledElsewhere(node.parent) ||
        (listened ??= LISTENED.test(source.getText()))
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
  };
});
