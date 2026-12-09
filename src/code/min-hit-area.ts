import { type Node } from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  moduleConstants,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import { tagOf, writtenClasses } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const SIZE = /^(size|w|h)-(?:(\d+(?:\.\d+)?)|\[(\d+(?:\.\d+)?)px\])$/;

const ANY_SIZE = /^(?:size|w|h|min-w|min-h)-/;

const GROWS = /^(?:p[xytrblse]?-|inset-)/;

const EXTENDED = /^(?:after|before)$/;

export const minHitArea = ratcheted<{
  functions?: string[];
  size?: number;
  spacing?: number;
}>(
  {
    functions: { items: { type: "string" }, type: "array" },
    size: { type: "number" },
    spacing: { type: "number" },
  },
  (
    _file,
    { functions = CLASS_FUNCTIONS, size = 24, spacing = 4 },
    report,
  ): Visitor => {
    let constants = new Map<string, Node>();
    return {
      JSXOpeningElement(node: Node) {
        const tag = tagOf(node);
        const classes = writtenClasses(node, constants, functions, true);
        if ((tag !== "button" && tag !== "a") || !classes) {
          return;
        }
        const sides: Record<string, number> = {};
        let written = "";
        for (const token of classes) {
          const utility = utilityOf(token);
          const [, side = "", steps, exact] = SIZE.exec(utility) ?? [];
          if (
            variantsOf(token).some((variant) => EXTENDED.test(variant)) ||
            GROWS.test(utility) ||
            (ANY_SIZE.test(utility) &&
              (!side || variantsOf(token).length > 0 || side in sides))
          ) {
            return;
          }
          if (side) {
            sides[side] = exact ? Number(exact) : Number(steps) * spacing;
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
      Program(program: Node) {
        constants = moduleConstants(program);
      },
    };
  },
);
