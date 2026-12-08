import {
  attributeName,
  elementName,
  elementOf,
  type Node,
} from "../lib/ast.ts";
import { expressionOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const MARKS: [RegExp, string, string][] = [
  [/(?<!\.)\.{3}(?!\.)/g, "…", "… for three periods"],
  [/(?<=\p{L})'(?=\p{L})/gu, "’", "’ for the apostrophe"],
  [/(?<![\d"=])"([^"\n=<>{}]+)"/g, "“$1”", "“ and ” for the quotes"],
];

export const smartPunctuation = ratcheted<{
  attributes?: string[];
  skip?: string[];
}>(
  {
    attributes: { items: { type: "string" }, type: "array" },
    skip: { items: { type: "string" }, type: "array" },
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
    },
    report,
    _project,
    source,
  ): Visitor => {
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
      const [start, end] = node?.range ?? [];
      if (
        !node ||
        start === undefined ||
        end === undefined ||
        typeof node.value !== "string" ||
        quoted(node)
      ) {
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
