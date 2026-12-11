import { type Fixer, type Node, type Visitor } from "../lib/ast.ts";
import {
  COPY_ATTRIBUTES,
  copySites,
  excerpt,
  NOT_COPY,
  placeOf,
  shown,
  TOAST_CALLS,
  written,
} from "../lib/copy.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const WORD = /\bsuccessfully\b/i;

const SUCCESSFULLY = /(\s*)\b(successfully)\b(\s+(\p{L}))?/giu;

function withoutSuccessfully(text: string, first: boolean) {
  let exact = true;
  const result = text.replaceAll(
    SUCCESSFULLY,
    (
      found: string,
      space: string,
      word: string,
      after: string | undefined,
      letter: string | undefined,
      offset: number,
    ) => {
      const before = text.slice(0, offset);
      const opens =
        before === "" ? first || letter !== undefined : /[.!?]$/.test(before);
      if (opens) {
        if (letter === undefined) {
          exact = false;
          return found;
        }
        return `${space}${word[0] === "S" ? letter.toUpperCase() : letter}`;
      }
      if (!space) {
        exact = false;
        return found;
      }
      return after ?? "";
    },
  );
  return exact ? result : null;
}

export const noSuccessfully = ratcheted(
  {
    attributes: list(COPY_ATTRIBUTES),
    calls: list(TOAST_CALLS),
    skip: list(NOT_COPY),
  },
  ({ options: { attributes, calls, skip }, report, source }): Visitor => {
    const fixOf = (node: Node, text: string) => {
      const held = written(node, source);
      const { first, last } = placeOf(node);
      const fixed =
        held?.text === text ? withoutSuccessfully(held.text, first) : null;
      return held &&
        fixed !== null &&
        (/[\p{L}\p{N}]/u.test(fixed) || !(first && last))
        ? (fixer: Fixer) => fixer.replaceTextRange(held.range, fixed)
        : undefined;
    };
    const rewrite = (node: Node, text: string) => {
      const copy = node.type === "TemplateElement" ? node.parent : node;
      const place = copy ? placeOf(copy) : { first: false, last: false };
      if (!place.first || !place.last) {
        return "Delete it.";
      }
      const whole = shown(node, text, source);
      const sentence = excerpt(whole, WORD);
      const rewritten = withoutSuccessfully(sentence, true);
      if (rewritten === null || !/[\p{L}\p{N}]/u.test(rewritten)) {
        return "Delete it.";
      }
      return sentence === whole
        ? `Write "${rewritten}".`
        : `Write "${sentence}" as "${rewritten}".`;
    };
    return copySites({ attributes, calls, skip }, (node, text) => {
      if (WORD.test(text)) {
        report({
          fix: fixOf(node, text),
          message: `"successfully" adds nothing to a message that already says what happened. ${rewrite(node, text)}`,
          node,
        });
      }
    });
  },
);
