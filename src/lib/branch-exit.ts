import { type Node, statementsOf } from "./ast.ts";

// Unknown control flow may still prevent the next statement from running.
export function mayExit(node: Node | undefined): boolean {
  switch (node?.type) {
    case undefined:
    case "EmptyStatement":
    case "ExpressionStatement":
    case "VariableDeclaration":
    case "FunctionDeclaration":
      return false;
    case "BlockStatement":
      return statementsOf(node).some(mayExit);
    case "IfStatement":
      return mayExit(node.consequent) || mayExit(node.alternate);
    default:
      return true;
  }
}
