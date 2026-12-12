import { ratcheted } from "../lib/ratchet.ts";

const DISABLE =
  /^\s*((?:oxlint|eslint)-disable(-next-line|-line)?)(?![\w-])([^]*)$/;

const REASON = /\s-{2,}\s+\S/;

const MISPLACED =
  /^([@\w./()-]+(?:\s*,\s*[@\w./()-]+)*)(?:\s*[:;]|\s+[-–—]+)\s*(\S[^]*)$/;

export const disableNeedsReason = ratcheted({}, ({ report, source }) => ({
  Program() {
    for (const comment of source.getAllComments()) {
      const text = typeof comment.value === "string" ? comment.value : "";
      const [, directive, scope, rest = ""] = DISABLE.exec(text) ?? [];
      if (!directive || REASON.test(rest)) {
        continue;
      }
      const rules = rest
        .trim()
        .replace(/\s*-{2,}$|\s+[-–—]+$/, "")
        .replaceAll(/\s+/g, " ");
      // A linter that reads this disable silences the report on it, so the other one must not report it either.
      if (
        !rules &&
        (scope === "-line" || (scope === undefined && comment.type === "Block"))
      ) {
        continue;
      }
      const written = rules ? `${directive} ${rules}` : directive;
      const [, names, reason] = MISPLACED.exec(rules) ?? [];
      report({
        message:
          names && reason
            ? `${written} puts its reason where the rule names go. Write it after two dashes: ${directive} ${names} -- ${reason}.`
            : `${written} has no reason. Say why this is the exception after two dashes: ${written} -- the reason.`,
        node: comment,
      });
    }
  },
}));
