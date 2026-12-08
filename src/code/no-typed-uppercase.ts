import { elementName, elementOf, type Node } from "../lib/ast.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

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

export const noTypedUppercase = ratcheted<{
  allow?: string[];
  skip?: string[];
}>(
  {
    allow: { items: { type: "string" }, type: "array" },
    skip: { items: { type: "string" }, type: "array" },
  },
  (
    _file,
    {
      allow = [],
      skip = ["code", "kbd", "pre", "samp", "script", "style", "var"],
    },
    report,
  ): Visitor => {
    const kept = new Set([...ACRONYMS, ...allow]);
    const quoted = (node: Node) => {
      let holder = node.parent;
      while (holder) {
        if (
          holder.type === "JSXElement" &&
          holder.openingElement &&
          skip.includes(elementName(elementOf(holder.openingElement)))
        ) {
          return true;
        }
        holder = holder.parent;
      }
      return false;
    };
    const check = (node: Node | undefined) => {
      const text =
        typeof node?.value === "string"
          ? node.value.replaceAll(/\s+/g, " ").trim()
          : "";
      const typed = (text.match(WORD) ?? []).filter(
        (word) => word.length > 1 && !kept.has(word),
      );
      if (!node || typed.length < 2 || /\p{Ll}/u.test(text) || quoted(node)) {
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
    };
    return {
      JSXExpressionContainer(node: Node) {
        if (
          node.parent?.type === "JSXElement" &&
          node.expression?.type === "Literal"
        ) {
          check(node.expression);
        }
      },
      JSXText: check,
    };
  },
);
