import { lastName, type Node, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf } from "../lib/classes.ts";
import { holders, tagOf, writtenClasses } from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const FORMATTERS = new Set(["padStart", "toFixed", "toLocaleString"]);

const FIXED_WIDTH = /^(?:tabular-nums|font-.*mono.*)$/;

export const tabularNumbers = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ options: { functions }, report }): Visitor => {
    const read = (opening: Node) =>
      writtenClasses(opening, functions)?.map(utilityOf);
    return {
      JSXExpressionContainer(node: Node) {
        const call = node.expression;
        const opening = node.parent?.openingElement;
        const formatter =
          call?.type === "CallExpression" &&
          call.callee?.type === "MemberExpression"
            ? (lastName(call.callee) ?? "")
            : "";
        if (
          node.parent?.type !== "JSXElement" ||
          !opening ||
          !tagOf(opening) ||
          !FORMATTERS.has(formatter)
        ) {
          return;
        }
        const set = [opening, ...holders(opening)].some((holder) => {
          const utilities = read(holder);
          return (
            !utilities || utilities.some((utility) => FIXED_WIDTH.test(utility))
          );
        });
        if (!set) {
          report({
            message: `<${tagOf(opening)}> shows a number from ${formatter}() in digits of different widths, so the text shifts when the number changes and columns of numbers don't line up. Add tabular-nums.`,
            node: opening,
          });
        }
      },
    };
  },
);
