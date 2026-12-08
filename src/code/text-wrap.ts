import { type Node } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, moduleConstants, utilityOf } from "../lib/classes.ts";
import { holders, tagOf, writtenClasses } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const HEADING = /^h[1-6]$/;

const WRAPS = /^text-(?:balance|pretty|wrap)$/;

const SETTLED =
  /^(?:text-(?:balance|pretty|wrap|nowrap)|whitespace-.+|truncate|line-clamp-.+|sr-only)$/;

function short(element: Node) {
  const [only, ...rest] = element.children ?? [];
  return (
    !only ||
    (rest.length === 0 &&
      only.type === "JSXText" &&
      String(only.value).trim().split(/\s+/).length < 4)
  );
}

export const textWrap = ratcheted<{ functions?: string[] }>(
  { functions: { items: { type: "string" }, type: "array" } },
  (_file, { functions = CLASS_FUNCTIONS }, report): Visitor => {
    let constants = new Map<string, Node>();
    const read = (opening: Node) =>
      writtenClasses(opening, constants, functions)?.map(utilityOf);
    return {
      JSXElement(node: Node) {
        const opening = node.openingElement;
        const tag = (opening && tagOf(opening)) ?? "";
        const heading = HEADING.test(tag);
        const own = opening && read(opening);
        if (
          !opening ||
          !own ||
          !(heading || tag === "p") ||
          short(node) ||
          own.some((utility) => SETTLED.test(utility)) ||
          holders(opening).some((holder) => {
            const outer = read(holder);
            return !outer || outer.some((utility) => WRAPS.test(utility));
          })
        ) {
          return;
        }
        report({
          message: heading
            ? `<${tag}> wraps wherever the line runs out, which can leave one word on its last line. Add text-balance, which evens out the lines of a heading.`
            : "<p> can end with one word on its last line. Add text-pretty.",
          node: opening,
        });
      },
      Program(program: Node) {
        constants = moduleConstants(program);
      },
    };
  },
);
