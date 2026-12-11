import { type Node, type Visitor } from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  classSites,
  isSlotAttribute,
  tokensOf,
  utilityOf,
  variantOf,
  variantsOf,
} from "../lib/classes.ts";
import { certainClasses, styleSets } from "../lib/elements.ts";
import { fontSizeOf, fontSizes } from "../lib/font-size.ts";
import { list, number } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const WEIGHTS: Record<string, number> = {
  black: 900,
  bold: 700,
  extrabold: 800,
  extralight: 200,
  light: 300,
  medium: 500,
  normal: 400,
  semibold: 600,
  thin: 100,
};

const WEIGHT = /^font-(?:\[(\d+)\]|(\w+))$/;

const ICON_FONT = /material-(?:symbols|icons)/;

const FONT_STYLES = new Set(["font", "fontSize", "fontWeight"]);

function weightOf(token: string) {
  const [, arbitrary, named = ""] = WEIGHT.exec(utilityOf(token)) ?? [];
  return arbitrary === undefined
    ? (WEIGHTS[named] ?? Number.NaN)
    : Number(arbitrary);
}

function sameVariants(first: string, second: string) {
  const variants = variantsOf(first);
  const others = variantsOf(second);
  return (
    variants.length === others.length &&
    others.every((variant) => variants.includes(variant))
  );
}

function rivals(
  token: string,
  others: string[],
  read: (token: string) => number,
) {
  return others.some(
    (other) =>
      other !== token &&
      Number.isFinite(read(other)) &&
      sameVariants(token, other),
  );
}

export const noLightSmallText = ratcheted(
  { functions: list(CLASS_FUNCTIONS), minimum: number(18), theme: list() },
  ({
    file,
    options: { functions, minimum, theme },
    project,
    report,
  }): Visitor => {
    const scale = fontSizes(project, theme, file);
    const sizeOf = (token: string) => fontSizeOf(utilityOf(token), scale);
    const sizeWith = (weight: string, tokens: string[]) => {
      const state = variantsOf(weight);
      const sizes = tokens.filter(
        (token) =>
          Number.isFinite(sizeOf(token)) &&
          (state.length > 0 || variantsOf(token).length === 0),
      );
      if (
        sizes.some((size) =>
          variantsOf(size).some((variant) => !state.includes(variant)),
        )
      ) {
        return undefined;
      }
      const deepest = Math.max(...sizes.map((size) => variantsOf(size).length));
      const [size, ...tied] = sizes.filter(
        (candidate) => variantsOf(candidate).length === deepest,
      );
      return tied.length === 0 ? size : undefined;
    };
    const check = (written: string[], around: string[], node: Node) => {
      const tokens = [...new Set(written)];
      for (const token of tokens) {
        const weight = weightOf(token);
        const size =
          weight < 400 && !rivals(token, around, weightOf)
            ? sizeWith(token, tokens)
            : undefined;
        const px = size ? sizeOf(size) : Number.NaN;
        if (size && px < minimum && !rivals(size, around, sizeOf)) {
          report({
            message: `${token} sets weight ${weight} on ${px}px text (${size}), and strokes that thin break up at small sizes. Write ${variantOf(token)}font-normal: text under ${minimum}px needs weight 400 or heavier.`,
            node,
          });
        }
      }
    };
    return classSites(functions, (strings, { attribute, tokens }) => {
      const opening = isSlotAttribute(attribute)
        ? undefined
        : attribute?.parent;
      if (
        tokens.some((token) => ICON_FONT.test(token)) ||
        (opening && styleSets(opening, FONT_STYLES))
      ) {
        return;
      }
      const classes = opening ? certainClasses(opening, functions) : null;
      if (attribute && classes) {
        check(classes, classes, attribute);
        return;
      }
      for (const { node, text } of strings) {
        check(tokensOf(text), tokens, node);
      }
    });
  },
);
