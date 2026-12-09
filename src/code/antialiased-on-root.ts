import { type Node } from "../lib/ast.ts";
import {
  classAttribute,
  CLASS_FUNCTIONS,
  moduleConstants,
  utilityOf,
} from "../lib/classes.ts";
import { describe, tagOf, writtenClasses } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const ROOTS = new Set(["body", "html"]);

export const antialiasedOnRoot = ratcheted<{ functions?: string[] }>(
  { functions: { items: { type: "string" }, type: "array" } },
  (_file, { functions = CLASS_FUNCTIONS }, report): Visitor => {
    let constants = new Map<string, Node>();
    return {
      JSXOpeningElement(node: Node) {
        const token = (writtenClasses(node, constants, functions) ?? []).find(
          (candidate) => utilityOf(candidate) === "antialiased",
        );
        if (token && !ROOTS.has(tagOf(node) ?? "")) {
          report({
            message: `${token} on ${describe(node)} smooths this element only, so the text beside it renders heavier. Set antialiased once on <html> or <body> and remove it here.`,
            node: classAttribute(node) ?? node,
          });
        }
      },
      Program(program: Node) {
        constants = moduleConstants(program);
      },
    };
  },
);
