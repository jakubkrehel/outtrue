import { type Node, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import {
  attributeOf,
  holders,
  isHost,
  MOTION,
  styleSets,
  tagOf,
  writtenClasses,
} from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const VIEWPORT = /^(?:min-)?w-(?:screen|[dls]vw|\[100[dls]?vw\])$/;

const VIEWPORT_WIDTH = /(?:screen|[dls]vw|\[100[dls]?vw\])(?=!?$)/;

const WIDTH = /^(?:(?:max-)?w|size)-/;

const CLIPPED =
  /^(?:overflow-(?:[xy]-)?(?:auto|clip|hidden|scroll)|contain-(?:content|paint|strict))$/;

const STYLED = new Set([
  "inlineSize",
  "maxInlineSize",
  "maxWidth",
  "position",
  "width",
]);

function inProp(opening: Node) {
  for (let holder = opening.parent; holder; holder = holder.parent) {
    if (holder.type === "JSXAttribute") {
      return true;
    }
  }
  return false;
}

export const noWScreen = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ options: { functions }, report }): Visitor => {
    const read = (opening: Node) =>
      writtenClasses(opening, functions)?.map(utilityOf);
    return {
      JSXOpeningElement(node: Node) {
        if (!isHost(node, MOTION)) {
          return;
        }
        const classes = writtenClasses(node, functions) ?? [];
        const utilities = classes.map(utilityOf);
        const wide = classes.find(
          (token) =>
            variantsOf(token).length === 0 && VIEWPORT.test(utilityOf(token)),
        );
        if (
          !wide ||
          utilities.some(
            (utility) => utility === "fixed" || utility.startsWith("max-w-"),
          ) ||
          classes.some(
            (token) =>
              variantsOf(token).length > 0 && WIDTH.test(utilityOf(token)),
          ) ||
          inProp(node) ||
          styleSets(node, STYLED) ||
          holders(node).some((holder) => {
            const outer = read(holder);
            return (
              !isHost(holder, MOTION) ||
              tagOf(holder) === "dialog" ||
              attributeOf(holder, "popover") !== undefined ||
              !outer ||
              outer.some(
                (utility) => utility === "fixed" || CLIPPED.test(utility),
              )
            );
          })
        ) {
          return;
        }
        report({
          message: `${wide} is the viewport width with the scrollbar included, so the page scrolls sideways wherever scrollbars take up space. Write ${wide.replace(VIEWPORT_WIDTH, "full")}, or clip the overflow on a parent.`,
          node,
        });
      },
    };
  },
);
