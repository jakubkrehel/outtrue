import { ratcheted } from "../lib/ratchet.ts";

const DISABLE =
  /^\s*((?:oxlint|eslint)-disable(?:-next-line|-line)?)(?![\w-])([^]*)$/;

const REASON = /\s--\s+\S/;

export const disableNeedsReason = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report, _project, source) => ({
    Program() {
      for (const comment of source.getAllComments()) {
        const text = typeof comment.value === "string" ? comment.value : "";
        const [, directive, rest = ""] = DISABLE.exec(text) ?? [];
        if (!directive || REASON.test(rest)) {
          continue;
        }
        const rules = rest.trim().replace(/\s*--\s*$/, "");
        const written = rules ? `${directive} ${rules}` : directive;
        report({
          message: `${written} has no reason. Say why this is the exception after two dashes: ${written} -- the reason.`,
          node: comment,
        });
      }
    },
  }),
);
