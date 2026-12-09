import {
  attributeName,
  elementOf,
  type Node,
  rootOf,
  valueNode,
} from "../lib/ast.ts";
import { keyOf, MOTION } from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { COLOR } from "../lib/values.ts";

function fixedStyleKey(property: Node) {
  const value = valueNode(property);
  const key = keyOf(property) ?? "";
  const fixed =
    value?.type === "Literal" &&
    (typeof value.value === "string" || typeof value.value === "number");
  const color = typeof value?.value === "string" && COLOR.test(value.value);
  return fixed && !color && !key.startsWith("--") ? key : "";
}

export const noInlineStyle = ratcheted(
  { allow: list([]), exempt: list(["next/og"]), motion: list(MOTION) },
  ({ options: { allow, exempt, motion }, report }) => {
    let exempted = false;
    return {
      ImportDeclaration(node: Node) {
        if (exempt.includes(String(node.source?.value))) {
          exempted = true;
        }
      },
      JSXAttribute(node: Node) {
        const owner = node.parent ? rootOf(elementOf(node.parent)) : null;
        const style = valueNode(node)?.expression;
        if (
          exempted ||
          motion.includes(owner ?? "") ||
          attributeName(node) !== "style" ||
          style?.type !== "ObjectExpression"
        ) {
          return;
        }
        for (const property of style.properties ?? []) {
          const key = fixedStyleKey(property);
          if (key && !allow.includes(key)) {
            report({
              message: `style sets ${key} to a fixed value. Use a class or a token, and keep style for values computed at runtime.`,
              node: property,
            });
          }
        }
      },
    };
  },
);
