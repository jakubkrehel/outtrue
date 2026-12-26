import { type Node, valueNode } from "../lib/ast.ts";
import { boolean, list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const DIRECTIVE =
  /^\s*(?:oxlint-|eslint-|biome-ignore|prettier-ignore|oxfmt-ignore|cspell:|noinspection\b|@ts-(?:expect-error|ignore|check|nocheck)|\/\s*<reference|[#@]\s*source(?:Mapping)?URL=|[#@]__(?:PURE|NO_SIDE_EFFECTS)__|(?:v8|c8|istanbul) ignore|@(?:vitest|jest)-environment|webpack[A-Z]|turbopack[A-Z]|@vite-ignore|@jsx|@format|@prettier|@refresh\b|!)/;

const CONFIG = /^\s*(?:eslint|globals?|exported)\s/;

const NEEDED =
  /^\s*@(?:deprecated|internal|license|preserve|generated)\b|\bthis (?:file|code) (?:is|was|has been) (?:auto(?:matically)?[- ]?)?generated\b|^\s*(?:auto(?:matically)?[- ]?)?generated (?:by|from|with|file|code)\b|\b(?:do not|don't|should not|must not) (?:be )?(?:edit|modif)|SPDX-License-Identifier|\bcopyright (?:\(c\)|©|\d{4})/im;

const WARNING = /^\s*(?:@?todo|fixme|xxx)\b/i;

const TAG = /^\s*[A-Za-z]\w*\s*$/;

const FALLTHROUGH = /falls?\s?through/i;

const BEFORE_CASE = /^\s*\}?\s*(?:case|default)\b/;

const LINT_CONFIG = /(?:^|\/)(?:\.eslintrc|(?:ox|es)lint\.config)\.[cm]?[jt]s$/;

const SEVERITY = /^(?:off|warn|error|[012])$/;

const COMMENTS = /^(?:\s|\/\/.*|\/\*[^]*?\*\/)*/;

const TYPES =
  /@(?:type|param|arg|argument|returns?|typedef|callback|enum|overload|template|satisfies|import)\b/;

const PLAIN_SCRIPT = /\.(?:[cm]?js|jsx)$/;

function textOf(comment: Node | undefined) {
  return typeof comment?.value === "string" ? comment.value : "";
}

function bodyOf(comment: Node | undefined) {
  return textOf(comment).replace(/^[\t ]*\*+/gm, "");
}

export const noComments = ratcheted(
  { allow: list([]), jsdoc: boolean(false) },
  ({ file, options: { allow, jsdoc }, report, source }) => {
    const allowed = allow.map((pattern) => new RegExp(pattern));
    const isLintConfig = LINT_CONFIG.test(file);
    const empty: [number, number][] = [];
    const spans = new Map<number, number>();
    const settings: number[] = [];
    const collect = (node: Node) => {
      if (node.body?.length === 0 && node.range) {
        empty.push(node.range);
      }
    };
    const span = (node: Node) => {
      if (isLintConfig && node.range) {
        spans.set(node.range[0], node.range[1]);
      }
    };
    return {
      BlockStatement: collect,
      ObjectExpression: span,
      Property(node: Node) {
        span(node);
        const value = valueNode(node);
        const level =
          value?.type === "ArrayExpression" ? value.elements?.[0] : value;
        if (
          isLintConfig &&
          level?.type === "Literal" &&
          SEVERITY.test(String(level.value)) &&
          node.range
        ) {
          settings.push(node.range[0]);
        }
      },
      "Program:exit"() {
        const code = source.getText();
        const explainsSetting = (end: number) => {
          const from = end + (COMMENTS.exec(code.slice(end))?.[0].length ?? 0);
          const to = spans.get(from) ?? from;
          return settings.some((at) => from <= at && at < to);
        };
        const comments = source.getAllComments();
        const continues = (index: number) => {
          const [previous, comment] = [comments[index - 1], comments[index]];
          return (
            previous?.type === "Line" &&
            comment?.type === "Line" &&
            comment.loc?.start.line === (previous.loc?.start.line ?? 0) + 1 &&
            previous.range &&
            comment.range &&
            code.slice(previous.range[1], comment.range[0]).trim() === ""
          );
        };
        for (const [index, comment] of comments.entries()) {
          const text = textOf(comment);
          const body = bodyOf(comment);
          const isBlock = comment.type === "Block";
          const isJsdoc = isBlock && text.startsWith("*");
          const [start = -1, end = -1] = comment.range ?? [];
          const after = code.slice(end);
          if (
            continues(index) ||
            (comment.type !== "Line" && !isBlock) ||
            DIRECTIVE.test(body) ||
            (isBlock && CONFIG.test(body)) ||
            NEEDED.test(body) ||
            WARNING.test(body) ||
            (isBlock && TAG.test(body) && after.trimStart().startsWith("`")) ||
            (FALLTHROUGH.test(text) && BEFORE_CASE.test(after)) ||
            (isJsdoc &&
              (jsdoc || (PLAIN_SCRIPT.test(file) && TYPES.test(text)))) ||
            allowed.some((pattern) => pattern.test(text)) ||
            empty.some(([from, to]) => from < start && start < to) ||
            (settings.length > 0 && explainsSetting(end))
          ) {
            continue;
          }
          let first = "";
          for (
            let at = index;
            !first && at < comments.length && (at === index || continues(at));
            at++
          ) {
            [first = ""] = bodyOf(comments[at]).trim().split("\n");
          }
          const excerpt = first.length > 40 ? `${first.slice(0, 40)}…` : first;
          report({
            message: excerpt
              ? `"${excerpt}" is a comment. Name things so the code reads without it, or put the reason in the commit message.`
              : "This comment is empty. Remove it.",
            node: comment,
          });
        }
      },
      StaticBlock: collect,
    };
  },
);
