import { mayExit } from "../lib/branch-exit.ts";
import {
  attributeName,
  elementName,
  elementOf,
  FUNCTIONS,
  lastName,
  nameOf,
  type Node,
  statementsOf,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { attributeOf, expressionOf, textOf } from "../lib/elements.ts";
import { isMotionMember } from "../lib/motion.ts";
import { ratcheted } from "../lib/ratchet.ts";

const CONDITIONS = new Set([
  "ConditionalExpression",
  "IfStatement",
  "LogicalExpression",
  "SwitchStatement",
]);

const GUARDS = new Set(["IfStatement", "SwitchStatement"]);

const LOOPS = new Set(["flatMap", "map"]);

const PARTS = /(?:Content|Indicator|Panel|Popup)$/;

function guarded(block: Node, statement: Node) {
  const statements = statementsOf(block);
  return statements
    .slice(0, Math.max(statements.indexOf(statement), 0))
    .some((earlier) => GUARDS.has(earlier.type) && mayExit(earlier));
}

function itemName(callback: Node, call: Node) {
  const [item, index] = callback.params ?? [];
  if (lastName(call.callee?.object) === "Children") {
    return nameOf(index);
  }
  if (item?.type === "ObjectPattern") {
    const names = (item.properties ?? []).flatMap((property) => {
      const value = valueNode(property);
      return (
        nameOf(value?.type === "AssignmentPattern" ? value.left : value) ?? []
      );
    });
    return names.find((name) => name === "id") ?? names[0] ?? nameOf(index);
  }
  return nameOf(item) ?? nameOf(index);
}

function itemOf(attribute: Node, text: (node: Node) => string) {
  let key: Node | undefined;
  let child = attribute;
  let current = attribute.parent;
  while (current) {
    const opening = current.openingElement;
    const name = opening ? elementName(elementOf(opening)) : "";
    if (
      CONDITIONS.has(current.type) ||
      current.type === "JSXAttribute" ||
      PARTS.test(name) ||
      (name === "LayoutGroup" && opening && attributeOf(opening, "id")) ||
      (current.type === "BlockStatement" && guarded(current, child))
    ) {
      return null;
    }
    key ??= opening && expressionOf(attributeOf(opening, "key"));
    if (FUNCTIONS.has(current.type)) {
      const call = current.parent;
      if (
        call?.type !== "CallExpression" ||
        call.callee?.type !== "MemberExpression" ||
        !LOOPS.has(lastName(call.callee) ?? "")
      ) {
        return null;
      }
      if (key?.type === "TemplateLiteral" && key.expressions?.length) {
        return text(key).slice(1, -1);
      }
      const expression =
        key && key.type !== "Literal" && key.type !== "TemplateLiteral"
          ? text(key)
          : itemName(current, call);
      return expression ? `\${${expression}}` : "";
    }
    child = current;
    current = current.parent;
  }
  return null;
}

export const uniqueLayoutId = ratcheted({}, ({ report, source }): Visitor => ({
  JSXAttribute(node: Node) {
    const id = textOf(node);
    const item =
      attributeName(node) === "layoutId" &&
      id !== null &&
      isMotionMember(node.parent)
        ? itemOf(node, (held) => source.getText(held))
        : null;
    if (item !== null) {
      const example = item ? `: layoutId={\`${id}-${item}\`}` : "";
      report({
        message: `layoutId="${id}" is on every element this map renders, and a layoutId has to be unique among mounted elements. Render the element for one item only, or build the id from the item's key${example}.`,
        node,
      });
    }
  },
}));
