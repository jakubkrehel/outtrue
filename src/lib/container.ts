import type { Node } from "./ast.ts";

const PASSING = new Set([
  "ConditionalExpression",
  "JSXExpressionContainer",
  "LogicalExpression",
]);

export function containerOf(opening: Node) {
  let holder = opening.parent?.parent;
  while (holder && PASSING.has(holder.type)) {
    holder = holder.parent;
  }
  return holder?.type === "JSXElement" || holder?.type === "JSXFragment"
    ? holder
    : null;
}
