import {
  attributeName,
  elementName,
  elementOf,
  lastName,
  type Node,
} from "../lib/ast.ts";
import { attributeOf, textOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const CONDITIONS = new Set([
  "ConditionalExpression",
  "IfStatement",
  "LogicalExpression",
  "SwitchStatement",
]);

const FUNCTIONS = new Set([
  "ArrowFunctionExpression",
  "FunctionDeclaration",
  "FunctionExpression",
]);

const LOOPS = new Set(["flatMap", "map"]);

function looped(attribute: Node) {
  let current = attribute.parent;
  while (current) {
    const opening = current.openingElement;
    const grouped =
      opening &&
      elementName(elementOf(opening)) === "LayoutGroup" &&
      attributeOf(opening, "id");
    if (CONDITIONS.has(current.type) || grouped) {
      return false;
    }
    if (FUNCTIONS.has(current.type)) {
      const call = current.parent;
      return (
        call?.type === "CallExpression" &&
        call.callee?.type === "MemberExpression" &&
        LOOPS.has(lastName(call.callee) ?? "")
      );
    }
    current = current.parent;
  }
  return false;
}

export const uniqueLayoutId = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => ({
    JSXAttribute(node: Node) {
      const id = textOf(node);
      if (attributeName(node) === "layoutId" && id !== null && looped(node)) {
        report({
          message: `layoutId="${id}" is on every element this map renders, and a layoutId has to be unique among mounted elements. Render the element for one item only, or write an id per item: layoutId={\`${id}-\${id}\`}.`,
          node,
        });
      }
    },
  }),
);
