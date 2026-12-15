import {
  attributeName,
  directiveOf,
  elementOf,
  isClassAttribute,
  markupKind,
  nameOf,
  type Node,
  stringOf,
  valueNode,
} from "./ast.ts";

const SLOT = /^[a-z][A-Za-z0-9]*ClassName$/;

export function isSlotAttribute(node: Node | undefined) {
  return node?.type === "JSXAttribute" && SLOT.test(attributeName(node) ?? "");
}

export function classAttribute(opening: Node) {
  return (opening.attributes ?? []).find(isClassAttribute);
}

export function hasClassList(opening: Node | undefined) {
  return (
    opening?.attributes?.some((attr) => attributeName(attr) === "classList") ??
    false
  );
}

export function classAttributes(opening: Node) {
  return (opening.attributes ?? []).filter(
    (attr) =>
      isClassAttribute(attr) ||
      (attributeName(attr) === "classList" &&
        /^[a-z]/.test(nameOf(elementOf(opening)) ?? "") &&
        valueNode(attr)?.expression?.type === "ObjectExpression"),
  );
}

// Preserve the native node for every piece of text. A directive names the
// class in its key, while an interpolation contributes only whole tokens.
export type ClassInput =
  | { kind: "value"; node: Node }
  | { kind: "text"; node: Node; text: string }
  | { kind: "toggle"; node: Node; text: string; enabled: boolean | undefined }
  | { kind: "partial"; node: Node };

export function classInputs(attribute: Node): ClassInput[] {
  if (!isClassAttribute(attribute) && attribute.type !== "JSXAttribute")
    return [{ kind: "value", node: attribute }];
  if (attribute.type === "SvelteDirective") {
    const key = directiveOf(attribute);
    const text = nameOf(key);
    const condition = attribute.expression;
    const enabled =
      condition?.type === "Literal" ? Boolean(condition.value) : undefined;
    return key && text ? [{ kind: "toggle", node: key, text, enabled }] : [];
  }
  const value = valueNode(attribute);
  if (value) return [{ kind: "value", node: value }];
  if (!Array.isArray(attribute.value)) return [];
  return attribute.value.map((part, index, parts): ClassInput => {
    const left = parts[index - 1],
      right = parts[index + 1];
    if (markupKind(part) === "literal") {
      let text = stringOf(part) ?? "";
      if (left) text = text.replace(/^\S+/, "");
      if (right) text = text.replace(/\S+$/, "");
      return { kind: "text", node: part, text };
    }
    if (
      (left && !/\s$/.test(stringOf(left) ?? "")) ||
      (right && !/^\s/.test(stringOf(right) ?? ""))
    ) {
      return { kind: "partial", node: part };
    }
    return { kind: "value", node: part };
  });
}
