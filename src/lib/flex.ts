import {
  elementOf,
  type Fixer,
  innerRange,
  nameOf,
  CALLBACKS,
  type Node,
  valueNode,
} from "./ast.ts";
import { classAttribute, utilityOf, variantsOf } from "./classes.ts";
import { hostTag } from "./elements.ts";

const PASSED = new Set([
  "ArrowFunctionExpression",
  "BlockStatement",
  "ChainExpression",
  "ConditionalExpression",
  "FunctionExpression",
  "IfStatement",
  "JSXExpressionContainer",
  "JSXFragment",
  "LogicalExpression",
  "ParenthesizedExpression",
  "ReturnStatement",
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
]);

export function layoutParent(opening: Node) {
  let child = opening.parent;
  for (
    let holder = child?.parent;
    holder;
    child = holder, holder = holder.parent
  ) {
    if (holder.type === "JSXElement") {
      return holder.openingElement;
    }
    const passed =
      holder.type === "CallExpression"
        ? CALLBACKS.has(child?.type ?? "") &&
          (holder.arguments ?? []).some((argument) => argument === child)
        : PASSED.has(holder.type);
    if (!passed) {
      return undefined;
    }
  }
  return undefined;
}

export function unvaried(tokens: string[]) {
  return tokens
    .filter((token) => variantsOf(token).length === 0)
    .map(utilityOf);
}

const DISPLAY =
  /^(?:block|inline|inline-block|flex|inline-flex|grid|inline-grid|table|inline-table|table-[a-z-]+|contents|hidden|flow-root|list-item)$/;

export const DISPLAYED =
  /^(?:block|contents|flow-root|list-item|(?:inline-)?(?:flex|grid|table)|inline(?:-block)?|table-(?:caption|cell|column(?:-group)?|row(?:-group)?|(?:footer|header)-group)|\[display:.+\])$/;

const VISIBLE = /^(?:visible|\[visibility:.+\])$/;

export function revealsHidden(
  tokens: string[],
  hidden: "hidden" | "invisible",
  attribute = false,
) {
  const shows = hidden === "invisible" ? VISIBLE : DISPLAYED;
  return tokens.some(
    (token) =>
      (attribute || variantsOf(token).length > 0) &&
      shows.test(utilityOf(token)),
  );
}

const INLINE = new Set([
  "a",
  "abbr",
  "b",
  "bdi",
  "bdo",
  "button",
  "cite",
  "code",
  "data",
  "del",
  "dfn",
  "em",
  "i",
  "input",
  "ins",
  "kbd",
  "label",
  "mark",
  "output",
  "q",
  "s",
  "samp",
  "select",
  "small",
  "span",
  "strong",
  "sub",
  "sup",
  "textarea",
  "time",
  "u",
  "var",
]);

const TABLE = new Set([
  "caption",
  "col",
  "colgroup",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
]);

export function displayOf(opening: Node, tokens: string[]) {
  const written = unvaried(tokens).findLast((utility) => DISPLAY.test(utility));
  const tag = hostTag(opening) ?? "";
  if (written) {
    return written;
  }
  if (TABLE.has(tag)) {
    return "table";
  }
  return INLINE.has(tag) ? "inline" : "block";
}

export function isFlex(display: string) {
  return display === "flex" || display === "inline-flex";
}

export function lays(display: string) {
  return isFlex(display) || display === "grid" || display === "inline-grid";
}

export const COLUMN = /^flex-col(?:-reverse)?$/;

const ROW = /^flex-row(?:-reverse)?$/;

const WRAPS = /^flex-wrap(?:-reverse)?$/;

export function isColumn(tokens: string[]) {
  return (
    unvaried(tokens).some((utility) => COLUMN.test(utility)) &&
    !tokens.some(
      (token) => variantsOf(token).length > 0 && ROW.test(utilityOf(token)),
    )
  );
}

export function isOneLineRow(display: string, tokens: string[]) {
  return (
    isFlex(display) &&
    !isColumn(tokens) &&
    !unvaried(tokens).some((utility) => WRAPS.test(utility))
  );
}

function plainString(node: Node | undefined) {
  return node?.type === "Literal" &&
    typeof node.value === "string" &&
    typeof node.raw === "string" &&
    /^(["'])[^"'&\\]*\1$/.test(node.raw)
    ? node
    : undefined;
}

export function addClass(
  opening: Node,
  added: string,
  attributeName: string,
  functions: string[],
) {
  const attribute = classAttribute(opening);
  if (!attribute) {
    const end = elementOf(opening)?.range?.[1];
    const { typeArguments, typeParameters } = opening as Node & {
      typeArguments?: unknown;
      typeParameters?: unknown;
    };
    if (end === undefined || typeArguments || typeParameters) {
      return undefined;
    }
    return (fixer: Fixer) =>
      fixer.replaceTextRange([end, end], ` ${attributeName}="${added}"`);
  }
  const value = valueNode(attribute);
  const held =
    value?.type === "JSXExpressionContainer" ? value.expression : value;
  const string = plainString(
    held?.type === "CallExpression" &&
      functions.includes(nameOf(held.callee) ?? "")
      ? held.arguments?.[0]
      : held,
  );
  const text = typeof string?.value === "string" ? string.value : "";
  const inner = string && innerRange(string, text);
  if (!inner) {
    return undefined;
  }
  const kept = text.trimEnd();
  const at = inner[0] + kept.length;
  return (fixer: Fixer) =>
    fixer.replaceTextRange([at, at], kept ? ` ${added}` : added);
}

export const CHILDREN = /^(?:\*{1,2}|\[&.+\])$/;

export const DESCENDANTS = /^(?:\*\*|\[&_.+\])$/;
