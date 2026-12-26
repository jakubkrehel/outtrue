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
import { utilityOf } from "./classes.ts";
import { type Source } from "./directives.ts";
import { attributeOf, expressionOf, keyOf } from "./elements.ts";
import { visibleTokens } from "./visible-tokens.ts";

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

function calleeName(callee: Node | undefined): string {
  if (callee?.type === "MemberExpression" && !callee.computed) {
    const object = calleeName(callee.object);
    const property = nameOf(callee.property);
    return object && property ? `${object}.${property}` : "";
  }
  return callee?.type === "Identifier" ? (nameOf(callee) ?? "") : "";
}

function toastValues(call: Node): Node[] {
  return (call.arguments ?? []).flatMap((argument, index): Node[] => {
    if (argument.type !== "ObjectExpression") {
      return index === 0 ? [argument] : [];
    }
    return (argument.properties ?? []).flatMap((property): Node[] => {
      const key = keyOf(property);
      const value = valueNode(property);
      return key !== null && TOAST_KEYS.has(key) && value ? [value] : [];
    });
  });
}

function textNodes(node: Node | null | undefined, quasis = false): Node[] {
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

function copyText(node: Node) {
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
    delimiter: node.type === "TemplateElement" ? "`" : raw.slice(0, before),
    range: [start + before, end - after] as [number, number],
    text: raw.slice(before, raw.length - after),
  };
}

function isCodeElement(opening: Node, skip: string[]) {
  const name = elementName(elementOf(opening));
  const words = new Set(
    name.split(/[.:]|(?=[A-Z])/).map((word) => word.toLowerCase()),
  );
  return (
    attributeOf(opening, "classList") !== undefined ||
    skip.some((entry) => entry === name || words.has(entry.toLowerCase())) ||
    visibleTokens(opening).some(
      (token) => utilityOf(token) === "whitespace-pre",
    )
  );
}

export function copySites(
  {
    attributes,
    calls,
    skip,
  }: { attributes: string[]; calls: string[]; skip: string[] },
  check: (node: Node, toast: boolean) => void,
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
  const visit = (node: Node, toast = false) => {
    const text = copyText(node);
    if (typeof text === "string" && (toast || !isQuoted(node))) {
      check(node, toast);
    }
  };
  return {
    CallExpression(node: Node) {
      if (!calls.includes(calleeName(node.callee))) {
        return;
      }
      for (const value of toastValues(node)) {
        for (const held of textNodes(value, true)) {
          visit(held, true);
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
