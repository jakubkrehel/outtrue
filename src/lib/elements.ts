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
import { classAttribute, tokensOf } from "./classes.ts";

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

export function isHost(opening: Node, roots: string[]) {
  const element = elementOf(opening);
  const name = nameOf(element);
  return name
    ? name === name.toLowerCase()
    : roots.includes(rootOf(element) ?? "");
}

function collect(
  node: Node | null | undefined,
  constants: Map<string, Node>,
  functions: Set<string>,
  tokens: string[],
  certain: boolean,
): boolean {
  const each = (child: Node | null | undefined) =>
    collect(child, constants, functions, tokens, certain);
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
      return (node.expressions ?? []).every(each);
    }
    case "JSXExpressionContainer":
    case "TSAsExpression":
    case "TSSatisfiesExpression": {
      return each(node.expression);
    }
    case "CallExpression": {
      return (
        functions.has(nameOf(node.callee) ?? "") &&
        (node.arguments ?? []).every(each)
      );
    }
    case "ConditionalExpression": {
      return !certain && each(node.consequent) && each(node.alternate);
    }
    case "LogicalExpression": {
      if (certain) {
        return false;
      }
      return node.operator === "&&"
        ? each(node.right)
        : each(node.left) && each(node.right);
    }
    case "ArrayExpression": {
      return (node.elements ?? []).every(each);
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
      return name === "undefined" || (constant !== undefined && each(constant));
    }
    default: {
      return false;
    }
  }
}

export function writtenClasses(
  opening: Node,
  constants: Map<string, Node>,
  functions: string[],
  certain = false,
) {
  const attribute = classAttribute(opening);
  const tokens: string[] = [];
  if (hasSpread(opening)) {
    return null;
  }
  if (!attribute) {
    return tokens;
  }
  const known = new Map(constants);
  return collect(
    valueNode(attribute),
    known,
    new Set(functions),
    tokens,
    certain,
  )
    ? tokens
    : null;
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

export function tagOf(opening: Node) {
  const name = nameOf(elementOf(opening));
  return name && name === name.toLowerCase() ? name : null;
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
