import { type Node, valueNode, type Visitor } from "../lib/ast.ts";
import {
  classAttribute,
  classStrings,
  constantsOf,
  tokensOf,
} from "../lib/classes.ts";
import { copySites, NOT_COPY, TOAST_CALLS } from "../lib/copy.ts";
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

function typedInCapitals(text: string, kept: Set<string>) {
  let typed = 0;
  let end = 0;
  for (const match of text.matchAll(WORD)) {
    const [word] = match;
    const capital = /\p{Lu}/u.test(word);
    if (!capital || !/^\s+$/.test(text.slice(end, match.index))) {
      typed = 0;
    }
    end = match.index + word.length;
    if (capital && word.length > 1 && !kept.has(word)) {
      typed += 1;
    }
    if (typed > 1) {
      return true;
    }
  }
  return false;
}

function capitalized(node: Node) {
  for (let holder = node.parent; holder; holder = holder.parent) {
    const opening =
      holder.type === "JSXElement" ? holder.openingElement : undefined;
    if (
      opening &&
      classStrings(valueNode(classAttribute(opening)), constantsOf(opening))
        .flatMap(({ text }) => tokensOf(text))
        .includes("uppercase")
    ) {
      return true;
    }
  }
  return false;
}

export const noTypedUppercase = ratcheted(
  { allow: list([]), calls: list(TOAST_CALLS), skip: list(NOT_COPY) },
  ({ options: { allow, calls, skip }, report }): Visitor => {
    const kept = new Set([...ACRONYMS, ...allow]);
    return copySites({ calls, skip }, (node, written, toast) => {
      const text = written.replaceAll(/\s+/g, " ").trim();
      if (/\p{Ll}/u.test(text) || !typedInCapitals(text, kept)) {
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
      let styled = " and add the uppercase class";
      if (toast) {
        styled = "";
      } else if (capitalized(node)) {
        styled = ", which the uppercase class already shows in capitals";
      }
      report({
        message: `"${text}" is typed in capitals, so a screen reader may spell it out letter by letter and the copy can't be restyled. Write "${sentence}"${styled}.`,
        node,
      });
    });
  },
);
