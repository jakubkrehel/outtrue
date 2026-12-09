import { type Visitor } from "../lib/ast.ts";
import { copySites, NOT_COPY } from "../lib/copy.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const ACRONYMS = [
  "AI",
  "AM",
  "API",
  "CLI",
  "CSS",
  "CSV",
  "FAQ",
  "GMT",
  "HTML",
  "HTTP",
  "HTTPS",
  "ID",
  "JSON",
  "OK",
  "OTP",
  "PDF",
  "PM",
  "QR",
  "SDK",
  "SMS",
  "SQL",
  "SSO",
  "UI",
  "URL",
  "UTC",
  "UX",
  "VAT",
  "XML",
];

const WORD = /\p{L}[\p{L}'’]*/gu;

export const noTypedUppercase = ratcheted(
  { allow: list([]), skip: list(NOT_COPY) },
  ({ options: { allow, skip }, report }): Visitor => {
    const kept = new Set([...ACRONYMS, ...allow]);
    return copySites({ skip }, (node, written) => {
      const text = written.replaceAll(/\s+/g, " ").trim();
      const typed = (text.match(WORD) ?? []).filter(
        (word) => word.length > 1 && !kept.has(word),
      );
      if (typed.length < 2 || /\p{Ll}/u.test(text)) {
        return;
      }
      const lowered = text
        .toLowerCase()
        .replaceAll(WORD, (word) =>
          kept.has(word.toUpperCase()) ? word.toUpperCase() : word,
        );
      const sentence = lowered.replace(/\p{L}/u, (letter) =>
        letter.toUpperCase(),
      );
      report({
        message: `"${text}" is typed in capitals, so a screen reader may spell it out letter by letter and the copy can't be restyled. Write "${sentence}" and add the uppercase class.`,
        node,
      });
    });
  },
);
