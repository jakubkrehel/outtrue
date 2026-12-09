import { type Visitor } from "../lib/ast.ts";
import { COPY_ATTRIBUTES, copySites, NOT_COPY } from "../lib/copy.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const MARKS: [RegExp, string, string][] = [
  [/(?<!\.)\.{3}(?!\.)/g, "…", "… for three periods"],
  [/(?<=\p{L})'(?=\p{L})/gu, "’", "’ for the apostrophe"],
  [/(?<![\d"=])"([^"\n=<>{}]+)"/g, "“$1”", "“ and ” for the quotes"],
];

export const smartPunctuation = ratcheted(
  { attributes: list(COPY_ATTRIBUTES), skip: list(NOT_COPY) },
  ({ options: { attributes, skip }, report, source }): Visitor =>
    copySites({ attributes, skip }, (node) => {
      const [start, end] = node.range ?? [];
      if (start === undefined || end === undefined) {
        return;
      }
      const edge = node.type === "Literal" ? 1 : 0;
      const raw = source.getText(node);
      const text = raw.slice(edge, raw.length - edge);
      const advice: string[] = [];
      let written = text;
      for (const [pattern, mark, described] of MARKS) {
        const replaced = written.replaceAll(pattern, mark);
        if (replaced !== written) {
          advice.push(described);
          written = replaced;
        }
      }
      if (advice.length > 0) {
        report({
          fix: (fixer) =>
            fixer.replaceTextRange([start + edge, end - edge], written),
          message: `This copy has straight punctuation. Write ${advice.join(", ")}.`,
          node,
        });
      }
    }),
);
