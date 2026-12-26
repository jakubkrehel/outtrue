import {
  attributeName,
  isSpread,
  keyOf,
  markupKind,
  elementName,
  elementOf,
  nameOf,
  type Node,
  openingOf,
  rootOf,
  stringOf,
  valueNode,
} from "./ast.ts";
import { bindingOf } from "./bindings.ts";
import { analyzeClasses } from "./class-analysis.ts";
import { classAttributes } from "./class-inputs.ts";
import { tokensOf } from "./classes.ts";

export function attributeOf(opening: Node, name: string) {
  return (opening.attributes ?? []).find(
    (candidate) => attributeName(candidate) === name,
  );
}

export function hasSpread(opening: Node) {
  return (opening.attributes ?? []).some(isSpread);
}

export function hasSpreadAfter(attribute: Node) {
  const attributes = attribute.parent?.attributes ?? [];
  return attributes.findLastIndex(isSpread) > attributes.indexOf(attribute);
}

export function expressionOf(attribute: Node | undefined) {
  const held = valueNode(attribute);
  return markupKind(held) === "expression" ? held?.expression : held;
}

export { keyOf } from "./ast.ts";

export function importedTag(opening: Node) {
  let root = elementOf(opening);
  while (root?.type === "JSXMemberExpression") root = root.object;
  if (root?.type === "JSXIdentifier" && bindingOf(root)?.kind !== "import")
    return null;
  return rootOf(root);
}

export function tagOf(opening: Node) {
  const element = elementOf(opening);
  const name = element?.rawName ?? nameOf(element);
  return name && name === name.toLowerCase() ? name : null;
}

export function isHost(opening: Node, roots: string[]) {
  const element = elementOf(opening);
  return nameOf(element)
    ? tagOf(opening) !== null
    : roots.includes(rootOf(element) ?? "");
}

export function hostTag(opening: Node) {
  const property = isHost(opening, MOTION)
    ? nameOf(elementOf(opening)?.property)
    : null;
  return (
    tagOf(opening) ??
    (property && property === property.toLowerCase() ? property : null)
  );
}

export function classesOn(opening: Node, functions?: string[]) {
  return analyzeClasses(classAttributes(opening), functions);
}

function readClasses(
  opening: Node,
  functions: string[] | undefined,
  certain: boolean,
) {
  if (hasSpread(opening) || attributeOf(opening, "classList")) return null;
  const { strings, unknown } = classesOn(opening, functions);
  if (
    unknown.length ||
    (certain && strings.some((string) => string.conditional))
  )
    return null;
  return strings.flatMap(({ text }) => tokensOf(text));
}

export function writtenClasses(opening: Node, functions?: string[]) {
  return readClasses(opening, functions, false);
}

export function certainClasses(opening: Node, functions: string[]) {
  return readClasses(opening, functions, true);
}

export function hasText(node: Node): boolean {
  const kind = markupKind(node);
  if (kind === "text") {
    return (stringOf(node) ?? "").trim() !== "";
  }
  if (kind === "expression") {
    return !!node.expression && node.expression.type !== "JSXEmptyExpression";
  }
  return (node.children ?? []).some(hasText);
}

export function childElements(element: Node) {
  const children = (element.children ?? []).filter(
    (child) =>
      (markupKind(child) !== "text" &&
        child.type !== "JSXExpressionContainer") ||
      hasText(child),
  );
  return children.every((child) => openingOf(child) !== undefined)
    ? children
    : null;
}

export function textOf(attribute: Node | undefined) {
  const held = expressionOf(attribute);
  return markupKind(held) === "literal" ? stringOf(held) : null;
}

export function isOn(attribute: Node | undefined) {
  if (!attribute) return false;
  const held = expressionOf(attribute);
  if (held?.type === "Literal")
    return held.value !== false && held.value !== null;
  if (held?.type === "Identifier" && held.name === "undefined")
    return bindingOf(held) !== null;
  return true;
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
  if (
    opening.attributes?.some((attr) => {
      const name = attributeName(attr);
      return (
        name?.startsWith("style:") && properties.has(styleKey(name.slice(6)))
      );
    })
  )
    return true;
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

export const VISIBILITY = new Set(["display", "visibility"]);

export function overridesVisibility(opening: Node) {
  return styleSets(opening, VISIBILITY);
}

export function holders(opening: Node) {
  const found: Node[] = [];
  let holder = opening.parent?.parent;
  while (holder) {
    const parent = openingOf(holder);
    if (parent) found.push(parent);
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

export const LIVE_ROLES = new Set(["alert", "log", "status"]);
