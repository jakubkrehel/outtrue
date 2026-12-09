import {
  attributeName,
  elementName,
  elementOf,
  type Node,
  type Visitor,
} from "./ast.ts";
import { expressionOf } from "./elements.ts";

export const COPY_ATTRIBUTES = [
  "alt",
  "aria-description",
  "aria-label",
  "description",
  "label",
  "placeholder",
  "title",
];

export const NOT_COPY = [
  "code",
  "kbd",
  "pre",
  "samp",
  "script",
  "style",
  "var",
];

export function copySites(
  { attributes = [], skip }: { attributes?: string[]; skip: string[] },
  check: (node: Node, text: string) => void,
): Visitor {
  const isQuoted = (node: Node) => {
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
  const visit = (node: Node | undefined) => {
    if (node && typeof node.value === "string" && !isQuoted(node)) {
      check(node, node.value);
    }
  };
  return {
    JSXAttribute(node: Node) {
      const held = expressionOf(node);
      if (
        held?.type === "Literal" &&
        attributes.includes(attributeName(node) ?? "")
      ) {
        visit(held);
      }
    },
    JSXExpressionContainer(node: Node) {
      if (
        node.parent?.type === "JSXElement" &&
        node.expression?.type === "Literal"
      ) {
        visit(node.expression);
      }
    },
    JSXText: visit,
  };
}
