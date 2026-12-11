import { type Node, valueNode, type Visitor } from "../lib/ast.ts";
import {
  calleeName,
  COPY_ATTRIBUTES,
  copySites,
  copyText,
  NOT_COPY,
  placeOf,
  shown,
  TOAST_CALLS,
  type Toast,
  textNodes,
  toastSlots,
  written,
} from "../lib/copy.ts";
import { keyOf } from "../lib/elements.ts";
import { list, map } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const PLAYFUL = /\b(?:oops|whoops|woops|uh[- ]oh|yikes|oh no)\b/i;

const GENERIC = new Set([
  "an error has occurred",
  "an error occurred",
  "an unexpected error occurred",
  "an unknown error occurred",
  "error",
  "failed",
  "something went wrong",
  "unexpected error",
  "unknown error",
]);

const TEXT_KEYS = new Set([null, "description", "message", "title"]);

const SHOUTED = /!+(\s*)$/;

function bare(text: string) {
  return text
    .trim()
    .replace(/[.!]+$/, "")
    .trim()
    .toLowerCase();
}

function isGeneric(value: Node) {
  const [text, ...rest] = textNodes(value);
  return (
    (value.type === "Literal" || value.type === "TemplateLiteral") &&
    text !== undefined &&
    rest.length === 0 &&
    GENERIC.has(bare(copyText(text) ?? ""))
  );
}

function offersNothingElse(call: Node) {
  return (call.arguments ?? []).every((argument, index) =>
    argument.type === "ObjectExpression"
      ? (argument.properties ?? []).every((property) => {
          const key = keyOf(property);
          return key !== null && key !== "action";
        })
      : index === 0,
  );
}

function standsAlone({ call, key }: Toast) {
  return (
    offersNothingElse(call) &&
    toastSlots(call).every(
      (slot) =>
        slot.key === key || !TEXT_KEYS.has(slot.key) || isGeneric(slot.value),
    )
  );
}

export const plainErrorCopy = ratcheted(
  {
    attributes: list(COPY_ATTRIBUTES),
    calls: list(TOAST_CALLS),
    errors: map({ status: "error", type: "error", variant: "destructive" }),
    skip: list(NOT_COPY),
  },
  ({
    options: { attributes, calls, errors, skip },
    report,
    source,
  }): Visitor => {
    const sets = (property: Node) => {
      const key = keyOf(property);
      const value = valueNode(property);
      return (
        key !== null &&
        Object.hasOwn(errors, key) &&
        value?.type === "Literal" &&
        value.value === errors[key]
      );
    };
    const isMarked = (call: Node) =>
      calleeName(call.callee).endsWith(".error") ||
      (call.arguments ?? []).some(
        (argument) =>
          argument.type === "ObjectExpression" &&
          (argument.properties ?? []).some(sets),
      );
    const isError = ({ call, key }: Toast) =>
      key === "error" || (TEXT_KEYS.has(key) && isMarked(call));
    return copySites({ attributes, calls, skip }, (node, text, toast) => {
      const playful = PLAYFUL.exec(text)?.[0];
      if (playful) {
        report({
          message: `"${playful}" makes light of a failure. Say what failed and the next step, such as "Unable to save. Check your connection and try again."`,
          node,
        });
        return;
      }
      if (!toast || !isError(toast)) {
        return;
      }
      const { first, last } = placeOf(node);
      const said = shown(node, text, source);
      if (first && last && GENERIC.has(bare(text)) && standsAlone(toast)) {
        report({
          message: `"${said}" names neither what failed nor how to recover. Say what didn't happen and the next step, such as "Changes not saved. Check your connection and try again."`,
          node,
        });
        return;
      }
      if (!last || !SHOUTED.test(text) || /\?!*\s*$/.test(text)) {
        return;
      }
      const held = written(node, source);
      const fix = held && SHOUTED.test(held.text) ? held : null;
      report({
        fix: fix
          ? (fixer) =>
              fixer.replaceTextRange(
                fix.range,
                fix.text.replace(SHOUTED, ".$1"),
              )
          : undefined,
        message: `"${said}" ends in "!", which shouts at someone who is already stuck. End it with a period: "${said.replace(SHOUTED, ".")}".`,
        node,
      });
    });
  },
);
