import { ratcheted } from "../lib/ratchet.ts";

const DIRECTIVE =
  /^\s*(?:oxlint-|eslint-|biome-ignore|prettier-ignore|oxfmt-ignore|@ts-(?:expect-error|ignore|check|nocheck)|\/\s*<reference|[#@]__(?:PURE|NO_SIDE_EFFECTS)__|(?:v8|c8|istanbul) ignore|@(?:vitest|jest)-environment|webpack[A-Z]|turbopack[A-Z]|@vite-ignore|@jsx|@license|@preserve|!)/;

const TYPES = /@(?:type|param|returns?|typedef|template|satisfies|import)\b/;

const PLAIN_SCRIPT = /\.(?:[cm]?js|jsx)$/;

export const noComments = ratcheted<{ allow?: string[]; jsdoc?: boolean }>(
  {
    allow: { items: { type: "string" }, type: "array" },
    jsdoc: { type: "boolean" },
  },
  (file, { allow = [], jsdoc = false }, report, _project, source) => {
    const allowed = allow.map((pattern) => new RegExp(pattern));
    return {
      Program() {
        let last = -1;
        for (const comment of source.getAllComments()) {
          const text = typeof comment.value === "string" ? comment.value : "";
          const isJsdoc = comment.type === "Block" && text.startsWith("*");
          const line = comment.loc?.start.line ?? -1;
          const continues = comment.type === "Line" && line === last + 1;
          if (
            (comment.type !== "Line" && comment.type !== "Block") ||
            DIRECTIVE.test(text) ||
            (isJsdoc &&
              (jsdoc || (PLAIN_SCRIPT.test(file) && TYPES.test(text)))) ||
            allowed.some((pattern) => pattern.test(text))
          ) {
            continue;
          }
          last = comment.type === "Line" ? line : -1;
          if (continues) {
            continue;
          }
          const [first = ""] = text.replace(/^\*+/, "").trim().split("\n");
          const excerpt = first.length > 40 ? `${first.slice(0, 40)}…` : first;
          report({
            message: `"${excerpt}" is a comment. Name things so the code reads without it, or put the reason in the commit message.`,
            node: comment,
          });
        }
      },
    };
  },
);
