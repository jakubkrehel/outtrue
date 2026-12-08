import {
  attributeName,
  elementName,
  elementOf,
  type Node,
} from "../lib/ast.ts";
import { expressionOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const WORD = /[\p{L}\p{N}_]/u;

function finder(term: string) {
  const escaped = term.replaceAll(/[$()*+.?[\\\]^{|}]/g, "\\$&");
  const before = WORD.test(term[0] ?? "") ? "(?<![\\p{L}\\p{N}_])" : "";
  const after = WORD.test(term.at(-1) ?? "") ? "(?![\\p{L}\\p{N}_])" : "";
  return new RegExp(`${before}${escaped}${after}`, "giu");
}

export const copyTerms = ratcheted<{
  attributes?: string[];
  skip?: string[];
  terms?: Record<string, string>;
}>(
  {
    attributes: { items: { type: "string" }, type: "array" },
    skip: { items: { type: "string" }, type: "array" },
    terms: { additionalProperties: { type: "string" }, type: "object" },
  },
  (
    _file,
    {
      attributes = [
        "alt",
        "aria-description",
        "aria-label",
        "description",
        "label",
        "placeholder",
        "title",
      ],
      skip = ["code", "kbd", "pre", "samp", "script", "style", "var"],
      terms = {},
    },
    report,
  ): Visitor => {
    const finders = Object.entries(terms).map(
      ([term, written]) => [finder(term), written] as const,
    );
    if (finders.length === 0) {
      return {};
    }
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
      const text = node?.value;
      if (!node || typeof text !== "string" || quoted(node)) {
        return;
      }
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
    };
    return {
      JSXAttribute(node: Node) {
        const held = expressionOf(node);
        if (
          held?.type === "Literal" &&
          attributes.includes(attributeName(node) ?? "")
        ) {
          check(held);
        }
      },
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
