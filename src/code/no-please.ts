import { type Node, type Visitor } from "../lib/ast.ts";
import {
  COPY_ATTRIBUTES,
  copySites,
  copyText,
  excerpt,
  NOT_COPY,
  placeOf,
  shown,
  TOAST_CALLS,
  type Toast,
  toastSlots,
  written,
} from "../lib/copy.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const OPENING = /^(\s*)(p)lease,?\s+(\p{L})/iu;

const NEXT = /^\s*please,?\s+(\p{L}[\p{L}'’-]*)/iu;

const AGAIN = /\bagain\b/i;

const CLIMBS = new Set([
  "ConditionalExpression",
  "JSXExpressionContainer",
  "LogicalExpression",
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
]);

function spoken(node: Node): string {
  if (node.type === "JSXElement" || node.type === "JSXFragment") {
    return (node.children ?? []).map(spoken).join("");
  }
  const held = node.type === "JSXExpressionContainer" ? node.expression : node;
  return (held && copyText(held)) ?? " ";
}

function withoutPlease(text: string) {
  return text.replace(
    OPENING,
    (_found, space: string, initial: string, letter: string) =>
      `${space}${initial === "P" ? letter.toUpperCase() : letter}`,
  );
}

function opensToast({ call, key }: Toast) {
  return (
    (key !== "description" && key !== "message") ||
    !toastSlots(call).some((slot) => slot.key === null || slot.key === "title")
  );
}

export const noPlease = ratcheted(
  {
    allow: list(["hold", "wait"]),
    attributes: list(COPY_ATTRIBUTES),
    calls: list(TOAST_CALLS),
    skip: list(NOT_COPY),
  },
  ({
    options: { allow, attributes, calls, skip },
    report,
    source,
  }): Visitor => {
    const allowed = new Set(allow.map((word) => word.toLowerCase()));
    const sentenceOf = (node: Node, text: string) => {
      let piece = node.type === "TemplateElement" ? node.parent : node;
      while (piece?.parent && CLIMBS.has(piece.parent.type)) {
        piece = piece.parent;
      }
      const holder = piece?.parent;
      const children =
        holder?.type === "JSXElement" || holder?.type === "JSXFragment"
          ? (holder.children ?? [])
          : [];
      const said =
        node.type === "TemplateElement" ? shown(node, text, source) : text;
      const after = piece
        ? children
            .slice(children.indexOf(piece) + 1)
            .map(spoken)
            .join("")
        : "";
      return `${said}${after}`.trim().split(/(?<=[.!?])\s+/, 1)[0] ?? "";
    };
    const rewrite = (node: Node, text: string) => {
      const copy = node.type === "TemplateElement" ? node.parent : node;
      if (copy === undefined || !placeOf(copy).last) {
        const opening = withoutPlease(text.trimStart()).split(/\s/, 1)[0] ?? "";
        return `Start with "${opening}".`;
      }
      const whole = shown(node, text, source);
      const sentence = excerpt(whole, NEXT);
      return sentence === whole
        ? `Write "${withoutPlease(sentence)}".`
        : `Write "${sentence}" as "${withoutPlease(sentence)}".`;
    };
    const fixOf = (node: Node) => {
      const held = written(node, source);
      return held && OPENING.test(held.text)
        ? {
            range: held.range,
            text: withoutPlease(held.text),
          }
        : null;
    };
    return copySites({ attributes, calls, skip }, (node, text, toast) => {
      const next = NEXT.exec(text)?.[1];
      if (
        next === undefined ||
        allowed.has(next.toLowerCase()) ||
        AGAIN.test(sentenceOf(node, text)) ||
        !placeOf(node).first ||
        (toast && !opensToast(toast))
      ) {
        return;
      }
      const fix = fixOf(node);
      report({
        fix: fix
          ? (fixer) => fixer.replaceTextRange(fix.range, fix.text)
          : undefined,
        message: `"Please" in a routine instruction is a word that does no work. ${rewrite(node, text)}`,
        node,
      });
    });
  },
);
