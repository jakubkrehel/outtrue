import { type Visitor } from "../lib/ast.ts";
import { COPY_ATTRIBUTES, copySites, NOT_COPY } from "../lib/copy.ts";
import { list, map } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { escaped } from "../lib/text.ts";

const WORD = /[\p{L}\p{N}_]/u;

function finder(term: string) {
  const before = WORD.test(term[0] ?? "") ? "(?<![\\p{L}\\p{N}_])" : "";
  const after = WORD.test(term.at(-1) ?? "") ? "(?![\\p{L}\\p{N}_])" : "";
  return new RegExp(`${before}${escaped(term)}${after}`, "giu");
}

export const copyTerms = ratcheted(
  { attributes: list(COPY_ATTRIBUTES), skip: list(NOT_COPY), terms: map({}) },
  ({ options: { attributes, skip, terms }, report }): Visitor => {
    const finders = Object.entries(terms).map(
      ([term, written]) => [finder(term), written] as const,
    );
    if (finders.length === 0) {
      return {};
    }
    return copySites({ attributes, skip }, (node, text) => {
      for (const [pattern, written] of finders) {
        for (const [found] of text.matchAll(pattern)) {
          if (found !== written) {
            report({
              message: written
                ? `"${found}" is written "${written}" in this project's copy.`
                : `"${found}" is not used in this project's copy. Rewrite the sentence without it.`,
              node,
            });
          }
        }
      }
    });
  },
);
