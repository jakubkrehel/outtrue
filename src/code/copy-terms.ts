import { type Visitor } from "../lib/ast.ts";
import {
  COPY_ATTRIBUTES,
  copySites,
  NOT_COPY,
  TOAST_CALLS,
  written,
} from "../lib/copy.ts";
import { list, map } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { escaped } from "../lib/text.ts";

const WORD = /[\p{L}\p{N}_]/u;

function finder(term: string) {
  const before = WORD.test(term[0] ?? "")
    ? "(?<![\\p{L}\\p{N}_&@/]|[\\p{L}\\p{N}][.-])"
    : "";
  const after = WORD.test(term.at(-1) ?? "")
    ? "(?![\\p{L}\\p{N}_(]|[./@-][\\p{L}\\p{N}])"
    : "";
  return new RegExp(`${before}${escaped(term)}${after}`, "giu");
}

export const copyTerms = ratcheted(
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
    const finders = Object.entries(terms).map(
      ([term, spelled]) => [finder(term), spelled] as const,
    );
    if (finders.length === 0) {
      return {};
    }
    return copySites({ attributes, calls, skip }, (node) => {
      const prose = (written(node, source)?.text ?? "")
        .split("`")
        .filter((_part, index) => index % 2 === 0)
        .join(" ");
      for (const [pattern, spelled] of finders) {
        for (const [found] of prose.matchAll(pattern)) {
          if (found !== spelled) {
            report({
              message: spelled
                ? `"${found}" is written "${spelled}" in this project's copy.`
                : `"${found}" is not used in this project's copy. Rewrite the sentence without it.`,
              node,
            });
          }
        }
      }
    });
  },
);
