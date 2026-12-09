import {
  attributeName,
  cookedOf,
  elementName,
  elementOf,
  nameOf,
  type Node,
  rootOf,
  valueNode,
} from "./ast.ts";
import { classAttribute, constantsOf, tokensOf } from "./classes.ts";

export function attributeOf(opening: Node, name: string) {
  return (opening.attributes ?? []).find(
    (candidate) =>
      candidate.type === "JSXAttribute" && attributeName(candidate) === name,
  );
}

export function hasSpread(opening: Node) {
  return (opening.attributes ?? []).some(
    (candidate) => candidate.type === "JSXSpreadAttribute",
  );
}

export function expressionOf(attribute: Node | undefined) {
  const held = valueNode(attribute);
  return held?.type === "JSXExpressionContainer" ? held.expression : held;
}

export function keyOf(property: Node) {
  if (property.type !== "Property") {
    return null;
  }
  const { key } = property;
  return (
    nameOf(key) ?? (typeof key?.value === "string" ? String(key.value) : null)
  );
}

export function tagOf(opening: Node) {
  const name = nameOf(elementOf(opening));
  return name && name === name.toLowerCase() ? name : null;
}

export function isHost(opening: Node, roots: string[]) {
  const element = elementOf(opening);
  return nameOf(element)
    ? tagOf(opening) !== null
    : roots.includes(rootOf(element) ?? "");
}

function readClasses(opening: Node, functions: string[], certain: boolean) {
  const attribute = classAttribute(opening);
  const tokens: string[] = [];
  if (hasSpread(opening)) {
    return null;
  }
  if (!attribute) {
    return tokens;
  }
  const constants = constantsOf(opening);
  const classFunctions = new Set(functions);
  const open = new Set<Node>();
  const collect = (node: Node | null | undefined): boolean => {
    if (!node) {
      return true;
    }
    switch (node.type) {
      case "Literal": {
        if (typeof node.value === "string") {
          tokens.push(...tokensOf(node.value));
        }
        return true;
      }
      case "TemplateLiteral": {
        for (const quasi of node.quasis ?? []) {
          tokens.push(...tokensOf(cookedOf(quasi) ?? ""));
        }
        return (node.expressions ?? []).every(collect);
      }
      case "JSXExpressionContainer":
      case "TSAsExpression":
      case "TSSatisfiesExpression": {
        return collect(node.expression);
      }
      case "CallExpression": {
        return (
          classFunctions.has(nameOf(node.callee) ?? "") &&
          (node.arguments ?? []).every(collect)
        );
      }
      case "ConditionalExpression": {
        return !certain && collect(node.consequent) && collect(node.alternate);
      }
      case "LogicalExpression": {
        if (certain) {
          return false;
        }
        return node.operator === "&&"
          ? collect(node.right)
          : collect(node.left) && collect(node.right);
      }
      case "ArrayExpression": {
        return (node.elements ?? []).every(collect);
      }
      case "ObjectExpression": {
        return (node.properties ?? []).every((property) => {
          const key = keyOf(property);
          const applied = valueNode(property)?.value;
          if (key === null || (certain && typeof applied !== "boolean")) {
            return false;
          }
          if (applied !== false) {
            tokens.push(...tokensOf(key));
          }
          return true;
        });
      }
      case "Identifier": {
        const name = nameOf(node) ?? "";
        const constant = constants.get(name);
        if (name === "undefined") {
          return true;
        }
        if (!constant || open.has(constant)) {
          return false;
        }
        open.add(constant);
        const complete = collect(constant);
        open.delete(constant);
        return complete;
      }
      default: {
        return false;
      }
    }
  };
  return collect(valueNode(attribute)) ? tokens : null;
}

export function writtenClasses(opening: Node, functions: string[]) {
  return readClasses(opening, functions, false);
}

export function certainClasses(opening: Node, functions: string[]) {
  return readClasses(opening, functions, true);
}

export function childElements(element: Node) {
  const children = (element.children ?? []).filter(
    (child) =>
      !(
        child.type === "JSXText" &&
        typeof child.value === "string" &&
        child.value.trim() === ""
      ) &&
      !(
        child.type === "JSXExpressionContainer" &&
        child.expression?.type === "JSXEmptyExpression"
      ),
  );
  return children.every((child) => child.type === "JSXElement")
    ? children
    : null;
}

export function textOf(attribute: Node | undefined) {
  const held = expressionOf(attribute);
  return held?.type === "Literal" && typeof held.value === "string"
    ? held.value
    : null;
}

export function isOn(attribute: Node | undefined) {
  const held = expressionOf(attribute);
  return (
    attribute !== undefined &&
    !(held?.type === "Literal" && held.value === false)
  );
}

export function holders(opening: Node) {
  const found: Node[] = [];
  let holder = opening.parent?.parent;
  while (holder) {
    if (holder.type === "JSXElement" && holder.openingElement) {
      found.push(holder.openingElement);
    }
    holder = holder.parent;
  }
  return found;
}

export function describe(opening: Node) {
  return `<${elementName(elementOf(opening))}>`;
}

export function writtenText(element: Node) {
  const parts: string[] = [];
  for (const child of element.children ?? []) {
    const held =
      child.type === "JSXExpressionContainer" ? child.expression : child;
    if (
      (held?.type !== "JSXText" && held?.type !== "Literal") ||
      typeof held.value !== "string"
    ) {
      return null;
    }
    parts.push(held.value);
  }
  return parts.join("").replaceAll(/\s+/g, " ").trim();
}

export const MOTION = ["motion", "m"];

export const FIELDS = new Set(["input", "select", "textarea"]);

export const TYPED_INPUTS = new Set([
  "date",
  "datetime-local",
  "email",
  "month",
  "number",
  "password",
  "search",
  "tel",
  "text",
  "time",
  "url",
  "week",
]);

export const NAMING = ["aria-label", "aria-labelledby", "title"];

export function isNamed(opening: Node) {
  return NAMING.some((name) => attributeOf(opening, name));
}
