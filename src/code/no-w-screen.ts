import { type Node, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import { holders, writtenClasses } from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const VIEWPORT = /^(?:min-)?w-(?:screen|[dls]vw|\[100[dls]?vw\])$/;

const CLIPPED = /^overflow-(?:x-)?(?:auto|clip|hidden|scroll)$/;

export const noWScreen = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ options: { functions }, report }): Visitor => {
    const read = (opening: Node) =>
      writtenClasses(opening, functions)?.map(utilityOf);
    return {
      JSXOpeningElement(node: Node) {
        const classes = writtenClasses(node, functions) ?? [];
        const utilities = classes.map(utilityOf);
        const wide = classes
          .filter((token) => variantsOf(token).length === 0)
          .map(utilityOf)
          .find((utility) => VIEWPORT.test(utility));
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
    };
  },
);
