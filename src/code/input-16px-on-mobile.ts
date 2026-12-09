import { type Node, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import {
  attributeOf,
  certainClasses,
  FIELDS,
  tagOf,
  textOf,
  TYPED_INPUTS,
} from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { pixels } from "../lib/values.ts";

const NAMED: Record<string, number> = { "text-sm": 14, "text-xs": 12 };

const ANY_SIZE = /^text-(?:xs|sm|base|lg|\d?xl|\[\d*\.?\d+(?:px|rem)\])$/;

function sizeOf(utility: string) {
  return NAMED[utility] ?? pixels(utility.slice("text-[".length, -1));
}

export const input16pxOnMobile = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ options: { functions }, report }): Visitor => ({
    JSXOpeningElement(node: Node) {
      const tag = tagOf(node) ?? "";
      const type = attributeOf(node, "type");
      const classes = certainClasses(node, functions);
      if (
        !FIELDS.has(tag) ||
        !classes ||
        (tag === "input" && type && !TYPED_INPUTS.has(textOf(type) ?? ""))
      ) {
        return;
      }
      const sizes = classes.filter((token) => ANY_SIZE.test(utilityOf(token)));
      const [token, ...others] = sizes.filter(
        (candidate) => variantsOf(candidate).length === 0,
      );
      const size = token ? sizeOf(utilityOf(token)) : Number.NaN;
      if (
        !token ||
        others.length > 0 ||
        !(size < 16) ||
        sizes.some((candidate) =>
          variantsOf(candidate).some((variant) =>
            /^(?:max-|pointer-)/.test(variant),
          ),
        )
      ) {
        return;
      }
      report({
        message: `${token} makes this <${tag}> ${size}px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base sm:${token}, which keeps 16px on small screens.`,
        node,
      });
    },
  }),
);
