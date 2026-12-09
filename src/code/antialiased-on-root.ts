import { type Node, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, classAttribute, utilityOf } from "../lib/classes.ts";
import { describe, tagOf, writtenClasses } from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const ROOTS = new Set(["body", "html"]);

export const antialiasedOnRoot = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ options: { functions }, report }): Visitor => ({
    JSXOpeningElement(node: Node) {
      const token = (writtenClasses(node, functions) ?? []).find(
        (candidate) => utilityOf(candidate) === "antialiased",
      );
      if (token && !ROOTS.has(tagOf(node) ?? "")) {
        report({
          message: `${token} on ${describe(node)} smooths this element only, so the text beside it renders heavier. Set antialiased once on <html> or <body> and remove it here.`,
          node: classAttribute(node) ?? node,
        });
      }
    },
  }),
);
