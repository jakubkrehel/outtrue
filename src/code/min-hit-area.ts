import { type Node, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import { certainClasses, tagOf } from "../lib/elements.ts";
import { list, number } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { sizePixels } from "../lib/values.ts";

const SIZE = /^(size|w|h)-(.+)$/;

const ANY_SIZE = /^(?:size|w|h|min-w|min-h)-/;

const GROWS = /^(?:p[xytrblse]?-|inset-)/;

const EXTENDED = /^(?:after|before)$/;

export const minHitArea = ratcheted(
  { functions: list(CLASS_FUNCTIONS), size: number(24), spacing: number(4) },
  ({ options: { functions, size, spacing }, report }): Visitor => ({
    JSXOpeningElement(node: Node) {
      const tag = tagOf(node);
      const classes = certainClasses(node, functions);
      if ((tag !== "button" && tag !== "a") || !classes) {
        return;
      }
      const sides: Record<string, number> = {};
      let written = "";
      for (const token of classes) {
        const utility = utilityOf(token);
        const [, name = "", value = ""] = SIZE.exec(utility) ?? [];
        const length = sizePixels(value, spacing);
        const side = Number.isFinite(length) ? name : "";
        if (
          variantsOf(token).some((variant) => EXTENDED.test(variant)) ||
          GROWS.test(utility) ||
          (ANY_SIZE.test(utility) &&
            (!side || variantsOf(token).length > 0 || side in sides))
        ) {
          return;
        }
        if (side) {
          sides[side] = length;
          written = written ? `${written} ${token}` : token;
        }
      }
      const width = sides["size"] ?? sides["w"];
      const height = sides["size"] ?? sides["h"];
      if (width === undefined || height === undefined) {
        return;
      }
      const smallest = Math.min(width, height);
      if (smallest < size) {
        report({
          message: `${written} makes this <${tag}> ${smallest}px, under the ${size}px a target needs. Keep it that size and extend the hit area: relative after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2.`,
          node,
        });
      }
    },
  }),
);
