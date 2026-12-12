import {
  attributeName,
  cookedOf,
  elementName,
  elementOf,
  nameOf,
  type Node,
  rootOf,
  stringOf,
  valueNode,
} from "./ast.ts";
import { isShadowed } from "./bindings.ts";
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
  if (typeof key?.value === "string") {
    return key.value;
  }
  return property.computed ? null : nameOf(key);
}

function isApart(quasis: string[], index: number) {
  const before = quasis[index] ?? "";
  const after = quasis[index + 1] ?? "";
  return (
    (before === "" ? index === 0 : /\s$/.test(before)) &&
    (after === "" ? index === quasis.length - 2 : /^\s/.test(after))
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

export function hostTag(opening: Node, roots: string[] = MOTION) {
  const property = isHost(opening, roots)
    ? nameOf(elementOf(opening)?.property)
    : null;
  return (
    tagOf(opening) ??
    (property && property === property.toLowerCase() ? property : null)
  );
}

function readClasses(opening: Node, functions: string[], certain: boolean) {
  const attribute = classAttribute(opening);
  const tokens: string[] = [];
  if (hasSpread(opening) || attributeOf(opening, "classList")) {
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
        tokens.push(...tokensOf(stringOf(node) ?? ""));
        return true;
      }
      case "TemplateLiteral": {
        const quasis = (node.quasis ?? []).map(
          (quasi) => cookedOf(quasi) ?? "",
        );
        tokens.push(...quasis.flatMap(tokensOf));
        return (node.expressions ?? []).every(
          (expression, index) => isApart(quasis, index) && collect(expression),
        );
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
        if (!constant || open.has(constant) || isShadowed(node)) {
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

export function hasText(node: Node): boolean {
  if (node.type === "JSXText") {
    return (stringOf(node) ?? "").trim() !== "";
  }
  if (node.type === "JSXExpressionContainer") {
    return node.expression?.type !== "JSXEmptyExpression";
  }
  return (node.children ?? []).some(hasText);
}

export function childElements(element: Node) {
  const children = (element.children ?? []).filter(
    (child) =>
      (child.type !== "JSXText" && child.type !== "JSXExpressionContainer") ||
      hasText(child),
  );
  return children.every((child) => child.type === "JSXElement")
    ? children
    : null;
}

export function textOf(attribute: Node | undefined) {
  const held = expressionOf(attribute);
  return held?.type === "Literal" ? stringOf(held) : null;
}

export function isOn(attribute: Node | undefined) {
  const held = expressionOf(attribute);
  return (
    attribute !== undefined &&
    !(held?.type === "Literal" && held.value === false)
  );
}

const PASSED = new Set([
  "ConditionalExpression",
  "LogicalExpression",
  "TSAsExpression",
  "TSSatisfiesExpression",
]);

export function isMerged(opening: Node) {
  let held = opening.parent;
  while (
    held?.parent &&
    PASSED.has(held.parent.type) &&
    held.parent.test !== held
  ) {
    held = held.parent;
  }
  let holder = held?.parent;
  if (holder?.type === "JSXExpressionContainer") {
    if (holder.parent?.type === "JSXAttribute") {
      return attributeName(holder.parent) === "render";
    }
    holder = holder.parent;
  }
  return (
    holder?.openingElement !== undefined &&
    isOn(attributeOf(holder.openingElement, "asChild"))
  );
}

export function styleKey(key: string) {
  return key.startsWith("--")
    ? key
    : key.replaceAll(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
}

export function styleSets(opening: Node, properties: ReadonlySet<string>) {
  const style = attributeOf(opening, "style");
  const written = expressionOf(style);
  const held = /^TS(?:As|Satisfies)Expression$/.test(written?.type ?? "")
    ? written?.expression
    : written;
  return (
    style !== undefined &&
    (held?.type !== "ObjectExpression" ||
      (held.properties ?? []).some((property) => {
        const key = keyOf(property);
        return key === null || properties.has(styleKey(key));
      }))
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
    const text =
      held?.type === "JSXText" || held?.type === "Literal"
        ? stringOf(held)
        : null;
    if (text === null) {
      return null;
    }
    parts.push(text);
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
