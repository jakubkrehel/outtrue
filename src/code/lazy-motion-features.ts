import { attributeName, elementOf, type Node, rootOf } from "../lib/ast.ts";
import { describe } from "../lib/elements.ts";
import { isFrom } from "../lib/paths.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const NEEDS_MAX = new Set(["drag", "layout", "layoutId"]);

export const lazyMotionFeatures = ratcheted<{
  elements?: string[];
  features?: string;
}>(
  {
    elements: { items: { type: "string" }, type: "array" },
    features: { enum: ["domAnimation", "domMax"], type: "string" },
  },
  (_file, { elements = ["m"], features }, report): Visitor => {
    let loaded = features;
    return {
      ImportDeclaration(node: Node) {
        if (
          typeof node.source?.value !== "string" ||
          !isFrom(node.source.value, ["motion", "framer-motion"])
        ) {
          return;
        }
        for (const specifier of node.specifiers ?? []) {
          const name =
            typeof specifier.imported?.name === "string"
              ? specifier.imported.name
              : "";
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
