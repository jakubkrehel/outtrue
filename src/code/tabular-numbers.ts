import { lastName, type Node } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, moduleConstants, utilityOf } from "../lib/classes.ts";
import { holders, tagOf, writtenClasses } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const FORMATTERS = new Set(["padStart", "toFixed", "toLocaleString"]);

const FIXED_WIDTH = /^(?:tabular-nums|font-.*mono.*)$/;

export const tabularNumbers = ratcheted<{ functions?: string[] }>(
  { functions: { items: { type: "string" }, type: "array" } },
  (_file, { functions = CLASS_FUNCTIONS }, report): Visitor => {
    let constants = new Map<string, Node>();
    const read = (opening: Node) =>
      writtenClasses(opening, constants, functions)?.map(utilityOf);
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
      Program(program: Node) {
        constants = moduleConstants(program);
      },
    };
  },
);
