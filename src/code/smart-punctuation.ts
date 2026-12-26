import { type Node, type Visitor } from "../lib/ast.ts";
import { utilityOf } from "../lib/classes.ts";
import {
  COPY_ATTRIBUTES,
  copySites,
  NOT_COPY,
  TOAST_CALLS,
  written,
} from "../lib/copy.ts";
import { list, map } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { visibleTokens } from "../lib/visible-tokens.ts";

type Write = (found: string, ...groups: string[]) => string;

interface Mark {
  pattern: RegExp;
  spaced?: RegExp;
  typed: string[];
  write: (...typed: string[]) => Write;
  said: (found: string, replaced: string, typed: string[]) => string;
  monospaced: boolean;
}

const ASIDE = /(?<=\s)--(?=\s)|(?<=\p{L})--(?=\p{L})/gu;

const SPACED_ASIDE = /[^\S\n]*(?<=\s)--(?=\s)[^\S\n]*|(?<=\p{L})--(?=\p{L})/gu;

const MARKS: Mark[] = [
  {
    monospaced: true,
    pattern: /(?<!\.)\.{3}(?!\.)/g,
    said: (_found, replaced) => `${replaced} for three periods`,
    typed: ["…"],
    write: (ellipsis) => () => ellipsis,
  },
  {
    monospaced: true,
    pattern:
      /(?<=\p{L})(?<!\p{Script=Hebrew})'(?!\p{Script=Hebrew})(?=\p{L})/gu,
    said: (_found, replaced) => `${replaced} for the apostrophe`,
    typed: ["’"],
    write: (apostrophe) => () => apostrophe,
  },
  {
    monospaced: false,
    pattern: /(?<![\p{L}\d"=])"([^"\n=<>{}]+)"(?!\p{L})/gu,
    said: (_found, _replaced, [open, close]) =>
      `${open} and ${close} for the quotes`,
    typed: ["“", "”"],
    write:
      (open, close) =>
      (_found, quoted = "") =>
        `${open}${quoted}${close}`,
  },
  {
    monospaced: false,
    pattern:
      /(?<![\p{L}\p{N}_.,:/#+\-–])(?<!\(\d{3}\)\s?|\+\d{1,3}\s)[$€£]?(\d{1,4})-[$€£]?(\d{1,4})%?(?![\p{L}\p{N}_/\-–]|[.,:]\d)/gu,
    said: (found, replaced) => `${replaced} for the range ${found}`,
    typed: ["–"],
    write:
      (dash) =>
      (found, from = "", to = "") =>
        Number(from) < Number(to) && !(from.length === 3 && to.length === 4)
          ? found.replace("-", dash)
          : found,
  },
  {
    monospaced: false,
    pattern: ASIDE,
    said: (_found, replaced) => `${replaced.trim()} for the two hyphens`,
    spaced: SPACED_ASIDE,
    typed: ["—"],
    write: (dash) => () => dash,
  },
];

const MONOSPACED = /^font-.*mono.*$/;

const PASSED = new Set([
  "ConditionalExpression",
  "JSXExpressionContainer",
  "LogicalExpression",
  "TemplateLiteral",
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
]);

function inAttribute(node: Node) {
  let holder = node.parent;
  while (holder && PASSED.has(holder.type)) {
    holder = holder.parent;
  }
  return holder?.type === "JSXAttribute";
}

function isMonospaced(node: Node) {
  for (let holder = node.parent; holder; holder = holder.parent) {
    const opening =
      holder.type === "JSXElement" ? holder.openingElement : undefined;
    if (
      opening &&
      visibleTokens(opening).some((token) => MONOSPACED.test(utilityOf(token)))
    ) {
      return true;
    }
  }
  return false;
}

// split retains code and addresses in odd slots so only prose is rewritten.
const VERBATIM =
  /(`[^`]*(?:`|$)|(?:https?:\/\/|www\.|xn--)[^\s`]+|(?<!\S)[^\s`@]+@[^\s`@]+)/i;

export const smartPunctuation = ratcheted(
  {
    attributes: list(COPY_ATTRIBUTES),
    calls: list(TOAST_CALLS),
    skip: list(NOT_COPY),
    terms: map({}),
  },
  ({
    options: { attributes, calls, skip, terms },
    report,
    source,
  }): Visitor => {
    const spell = (typed: string) =>
      Object.hasOwn(terms, typed) ? (terms[typed] ?? typed) : typed;
    return copySites({ attributes, calls, skip }, (node, toast) => {
      const site = written(node, source);
      if (!site) {
        return;
      }
      const { delimiter, range, text } = site;
      const parts = text.split(VERBATIM);
      const prose = parts.filter((_part, index) => index % 2 === 0);
      const found = MARKS.filter(({ pattern }) =>
        prose.some((part) => part.search(pattern) >= 0),
      );
      if (found.length === 0) {
        return;
      }
      const monospaced = !toast && !inAttribute(node) && isMonospaced(node);
      const advice = new Set<string>();
      let unwritten = false;
      let unsafe = false;
      for (const mark of found) {
        const typed = mark.typed.map(spell);
        if (monospaced && !mark.monospaced) {
          continue;
        }
        if (typed.includes("")) {
          unwritten ||= mark.pattern === ASIDE;
          continue;
        }
        unsafe ||= typed.some((form) => {
          if (node.type === "JSXText") return /[<>{}&]/.test(form);
          if (form.includes(delimiter)) return true;
          if (node.parent?.type === "JSXAttribute") return form.includes("&");
          return (
            /[\\\r\n]/.test(form) || (delimiter === "`" && /[${]/.test(form))
          );
        });
        const write = mark.write(...typed);
        const pattern =
          mark.spaced && typed.some((form) => form !== form.trim())
            ? mark.spaced
            : mark.pattern;
        for (let index = 0; index < parts.length; index += 2) {
          parts[index] = (parts[index] ?? "").replaceAll(
            pattern,
            (match, ...groups) => {
              const replaced = write(match, ...groups.map(String));
              if (replaced !== match) {
                advice.add(mark.said(match, replaced, typed));
              }
              return replaced;
            },
          );
        }
      }
      const rewritten = parts.join("");
      const sentences = [
        advice.size > 0 && `Write ${[...advice].join(", ")}.`,
        unwritten &&
          "Rewrite the sentence without the two hyphens, since this project's copy does not use —.",
      ].filter(Boolean);
      if (sentences.length > 0) {
        report({
          fix:
            unwritten || unsafe || rewritten === text
              ? undefined
              : (fixer) => fixer.replaceTextRange(range, rewritten),
          message: `This copy has keyboard punctuation. ${sentences.join(" ")}`,
          node,
        });
      }
    });
  },
);
