import {
  attributeName,
  cookedOf,
  elementName,
  elementOf,
  nameOf,
  type Node,
  stringOf,
  valueNode,
  type Visitor,
} from "./ast.ts";
import {
  classAttribute,
  classStrings,
  constantsOf,
  tokensOf,
  utilityOf,
} from "./classes.ts";
import { type Source } from "./directives.ts";
import { expressionOf, keyOf } from "./elements.ts";

export const COPY_ATTRIBUTES = [
  "alt",
  "aria-description",
  "aria-label",
  "description",
  "label",
  "placeholder",
  "title",
];

export const NOT_COPY = [
  "code",
  "kbd",
  "pre",
  "samp",
  "script",
  "style",
  "syntax",
  "var",
];

export const TOAST_CALLS = [
  "toast",
  "toast.error",
  "toast.info",
  "toast.loading",
  "toast.message",
  "toast.promise",
  "toast.success",
  "toast.warning",
];

const TOAST_KEYS = new Set([
  "description",
  "error",
  "loading",
  "message",
  "success",
  "title",
]);

const WRAPPERS = new Set([
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
]);

export interface Toast {
  call: Node;
  key: string | null;
}

export function calleeName(callee: Node | undefined): string {
  if (callee?.type === "MemberExpression" && !callee.computed) {
    const object = calleeName(callee.object);
    const property = nameOf(callee.property);
    return object && property ? `${object}.${property}` : "";
  }
  return callee?.type === "Identifier" ? (nameOf(callee) ?? "") : "";
}

export interface Slot {
  key: string | null;
  value: Node;
}

export function toastSlots(call: Node): Slot[] {
  return (call.arguments ?? []).flatMap((argument, index): Slot[] => {
    if (argument.type !== "ObjectExpression") {
      return index === 0 ? [{ key: null, value: argument }] : [];
    }
    return (argument.properties ?? []).flatMap((property): Slot[] => {
      const key = keyOf(property);
      const value = valueNode(property);
      return key !== null && TOAST_KEYS.has(key) && value
        ? [{ key, value }]
        : [];
    });
  });
}

export function textNodes(
  node: Node | null | undefined,
  quasis = false,
): Node[] {
  switch (node?.type) {
    case "Literal": {
      return typeof node.value === "string" ? [node] : [];
    }
    case "TemplateLiteral": {
      return quasis || (node.expressions ?? []).length === 0
        ? (node.quasis ?? [])
        : [];
    }
    case "ConditionalExpression": {
      return [
        ...textNodes(node.consequent, quasis),
        ...textNodes(node.alternate, quasis),
      ];
    }
    case "LogicalExpression": {
      return [
        ...(node.operator === "&&" ? [] : textNodes(node.left, quasis)),
        ...textNodes(node.right, quasis),
      ];
    }
    default: {
      return node && WRAPPERS.has(node.type)
        ? textNodes(node.expression, quasis)
        : [];
    }
  }
}

export function copyText(node: Node) {
  return node.type === "TemplateElement"
    ? (cookedOf(node) ?? null)
    : stringOf(node);
}

export function written(node: Node, source: Source["sourceCode"]) {
  const [start, end] = node.range ?? [];
  if (start === undefined || end === undefined) {
    return null;
  }
  const raw = source.getText(node);
  const before = node.type === "JSXText" ? 0 : 1;
  let after = before;
  if (node.type === "TemplateElement" && !raw.endsWith("`")) {
    after = 2;
  }
  return {
    range: [start + before, end - after] as [number, number],
    text: raw.slice(before, raw.length - after),
  };
}

export function shown(node: Node, text: string, source: Source["sourceCode"]) {
  const whole =
    node.type === "TemplateElement" && node.parent
      ? source.getText(node.parent).slice(1, -1)
      : text;
  return whole.replaceAll(/\s+/g, " ").trim();
}

export function excerpt(text: string, pattern: RegExp) {
  return text.length > 80
    ? text
        .split(/(?<=[.!?])\s+/)
        .filter((sentence) => pattern.test(sentence))
        .join(" ")
    : text;
}

function isEmpty(child: Node) {
  const held =
    child.type === "JSXExpressionContainer" ? child.expression : child;
  if (held?.type === "JSXEmptyExpression") {
    return true;
  }
  const text =
    held?.type === "JSXText" || held?.type === "Literal"
      ? stringOf(held)
      : null;
  return text !== null && text.trim() === "";
}

function isText(child: Node) {
  return (
    (child.type === "JSXText" || child.type === "JSXExpressionContainer") &&
    !isEmpty(child)
  );
}

function besides(child: Node, holder: Node, counts: (child: Node) => boolean) {
  const children = holder.children ?? [];
  const index = children.indexOf(child);
  return {
    after: children.slice(index + 1).some(counts),
    before: children.slice(0, index).some(counts),
  };
}

export function placeOf(node: Node) {
  let first = true;
  let last = true;
  let current = node;
  if (node.type === "TemplateElement" && node.parent) {
    const quasis = node.parent.quasis ?? [];
    first = quasis[0] === node;
    last = quasis.at(-1) === node;
    current = node.parent;
  }
  let holder = current.parent;
  while (
    holder &&
    (holder.type === "ConditionalExpression" ||
      holder.type === "LogicalExpression" ||
      WRAPPERS.has(holder.type))
  ) {
    current = holder;
    holder = holder.parent;
  }
  if (holder?.type === "JSXExpressionContainer") {
    current = holder;
    holder = holder.parent;
  }
  if (holder?.type !== "JSXElement" && holder?.type !== "JSXFragment") {
    return { first, last };
  }
  const inside = besides(current, holder, (child) => !isEmpty(child));
  first &&= !inside.before;
  last &&= !inside.after;
  const outer = holder.parent;
  if (
    holder.type === "JSXElement" &&
    (outer?.type === "JSXElement" || outer?.type === "JSXFragment")
  ) {
    const around = besides(holder, outer, isText);
    first &&= !around.before;
    last &&= !around.after;
  }
  return { first, last };
}

function isCodeElement(opening: Node, skip: string[]) {
  const name = elementName(elementOf(opening));
  const words = new Set(
    name.split(/[.:]|(?=[A-Z])/).map((word) => word.toLowerCase()),
  );
  return (
    skip.some((entry) => entry === name || words.has(entry.toLowerCase())) ||
    classStrings(valueNode(classAttribute(opening)), constantsOf(opening))
      .flatMap(({ text }) => tokensOf(text))
      .some((token) => utilityOf(token) === "whitespace-pre")
  );
}

export function copySites(
  {
    attributes = [],
    calls = TOAST_CALLS,
    skip,
  }: { attributes?: string[]; calls?: string[]; skip: string[] },
  check: (node: Node, text: string, toast?: Toast) => void,
): Visitor {
  const code = new WeakMap<Node, boolean>();
  const isCode = (opening: Node) => {
    const known = code.get(opening);
    if (known !== undefined) {
      return known;
    }
    const found = isCodeElement(opening, skip);
    code.set(opening, found);
    return found;
  };
  const isQuoted = (node: Node) => {
    for (let holder = node.parent; holder; holder = holder.parent) {
      if (
        holder.type === "JSXElement" &&
        holder.openingElement &&
        isCode(holder.openingElement)
      ) {
        return true;
      }
    }
    return false;
  };
  const visit = (node: Node, toast?: Toast) => {
    const text = copyText(node);
    if (typeof text === "string" && (toast || !isQuoted(node))) {
      check(node, text, toast);
    }
  };
  return {
    CallExpression(node: Node) {
      if (!calls.includes(calleeName(node.callee))) {
        return;
      }
      for (const { key, value } of toastSlots(node)) {
        for (const held of textNodes(value, true)) {
          visit(held, { call: node, key });
        }
      }
    },
    JSXAttribute(node: Node) {
      if (attributes.includes(attributeName(node) ?? "")) {
        for (const held of textNodes(expressionOf(node))) {
          visit(held);
        }
      }
    },
    JSXExpressionContainer(node: Node) {
      if (
        node.parent?.type === "JSXElement" ||
        node.parent?.type === "JSXFragment"
      ) {
        for (const held of textNodes(node.expression)) {
          visit(held);
        }
      }
    },
    JSXText(node: Node) {
      visit(node);
    },
  };
}
