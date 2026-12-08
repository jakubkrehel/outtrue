import { type Node } from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  moduleConstants,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import { holders, writtenClasses } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const VIEWPORT = /^(?:min-)?w-(?:screen|[dls]vw|\[100[dls]?vw\])$/;

const CLIPPED = /^overflow-(?:x-)?(?:auto|clip|hidden|scroll)$/;

export const noWScreen = ratcheted<{ functions?: string[] }>(
  { functions: { items: { type: "string" }, type: "array" } },
  (_file, { functions = CLASS_FUNCTIONS }, report): Visitor => {
    let constants = new Map<string, Node>();
    const read = (opening: Node) =>
      writtenClasses(opening, constants, functions)?.map(utilityOf);
    const own = (opening: Node) =>
      writtenClasses(opening, constants, functions)
        ?.filter((token) => variantsOf(token).length === 0)
        .map(utilityOf);
    return {
      JSXOpeningElement(node: Node) {
        const utilities = read(node) ?? [];
        const wide = (own(node) ?? []).find((utility) =>
          VIEWPORT.test(utility),
        );
        if (
          !wide ||
          utilities.some(
            (utility) => utility === "fixed" || utility.startsWith("max-w-"),
          ) ||
          holders(node).some((holder) => {
            const outer = read(holder);
            return !outer || outer.some((utility) => CLIPPED.test(utility));
          })
        ) {
          return;
        }
        report({
          message: `${wide} is the viewport width with the scrollbar included, so the page scrolls sideways wherever scrollbars take up space. Write w-full, or clip the overflow on a parent.`,
          node,
        });
      },
      Program(program: Node) {
        constants = moduleConstants(program);
      },
    };
  },
);
