import {
  attributeName,
  elementOf,
  nameOf,
  type Node,
  rootOf,
  type Visitor,
} from "../lib/ast.ts";
import { describe } from "../lib/elements.ts";
import { isFrom, sourceOf } from "../lib/imports.ts";
import { list, option } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const NEEDS_MAX = new Set(["drag", "layout", "layoutId"]);

export const lazyMotionFeatures = ratcheted(
  {
    elements: list(["m"]),
    features: option<string>({
      enum: ["domAnimation", "domMax"],
      type: "string",
    })(),
  },
  ({ options: { elements, features }, report }): Visitor => {
    let loaded = features;
    return {
      ImportDeclaration(node: Node) {
        if (!isFrom(sourceOf(node) ?? "", ["motion", "framer-motion"])) {
          return;
        }
        for (const specifier of node.specifiers ?? []) {
          const name = nameOf(specifier.imported);
          if (name === "domMax" || (name === "domAnimation" && !loaded)) {
            loaded = name;
          }
        }
      },
      JSXAttribute(node: Node) {
        const opening = node.parent;
        const name = attributeName(node) ?? "";
        if (
          loaded !== "domAnimation" ||
          !opening ||
          !NEEDS_MAX.has(name) ||
          !elements.includes(rootOf(elementOf(opening)) ?? "") ||
          elementOf(opening)?.type !== "JSXMemberExpression"
        ) {
          return;
        }
        report({
          message: `${name} on ${describe(opening)} needs domMax, and LazyMotion loads domAnimation here, so it does nothing. Load domMax, or remove ${name}.`,
          node,
        });
      },
    };
  },
);
