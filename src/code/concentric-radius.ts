import { elementName, elementOf, type Node, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import { certainClasses, childElements } from "../lib/elements.ts";
import { list, number } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { themed } from "../lib/theme.ts";
import { pixels } from "../lib/values.ts";

const RADII: Record<string, number> = {
  "": 4,
  "2xl": 16,
  "3xl": 24,
  "4xl": 32,
  lg: 8,
  md: 6,
  none: 0,
  sm: 4,
  xl: 12,
  xs: 2,
};

const THEME_RADIUS = /--radius-([\w-]+)\s*:\s*([^;]+);/g;

const THEME_SPACING = /--spacing\s*:\s*([^;]+);/;

const SPACING_STEPS =
  /^(?:--spacing\(\s*(\d*\.?\d+)\s*\)|calc\(\s*var\(--spacing\)\s*\*\s*(\d*\.?\d+)\s*\))$/;

const scaleOf = themed((sheets, spacing: number) => {
  const written: Record<string, string> = {};
  let step = spacing;
  for (const css of sheets) {
    for (const [, name = "", value = ""] of css.matchAll(THEME_RADIUS)) {
      written[name] = value.trim();
    }
    const [, themeStep] = THEME_SPACING.exec(css) ?? [];
    if (themeStep !== undefined) {
      step = pixels(themeStep.trim());
    }
  }
  const radii = { ...RADII };
  for (const [name, value] of Object.entries(written)) {
    const [, called, multiplied] = SPACING_STEPS.exec(value) ?? [];
    const steps = called ?? multiplied;
    radii[name] = steps === undefined ? pixels(value) : Number(steps) * step;
  }
  return { radii, step };
});

const ROUNDED = /^rounded(?:-(.+))?$/;

const PADDING = /^p[xytrblse]?-/;

const OFF_EDGE =
  /^(?:m[xytrblse]?-.+|absolute|fixed|sticky|self-.+|justify-self-.+|place-self-.+|(?:w|h|size|max-w|max-h)-(?!full$).+)$/;

const SPREAD =
  /^(?:(?:items|justify|content|place-items|place-content)-(?!stretch$|start$|normal$).+)$/;

const BORDER = /^border(?:-(\d+))?$/;

const WIDEST_PADDING = 8;

function only(tokens: string[], pattern: RegExp) {
  const matches = tokens.filter((token) => pattern.test(utilityOf(token)));
  const [token] = matches;
  return matches.length === 1 && token && variantsOf(token).length === 0
    ? utilityOf(token)
    : null;
}

export const concentricRadius = ratcheted(
  { functions: list(CLASS_FUNCTIONS), spacing: number(4), theme: list() },
  ({ options: { functions, spacing, theme }, project, report }): Visitor => {
    const { radii, step } = scaleOf(project, theme, spacing);
    const radiusOf = (utility: string | null) => {
      const [matched, name = ""] = ROUNDED.exec(utility ?? "") ?? [];
      if (matched === undefined) {
        return Number.NaN;
      }
      return name.startsWith("[")
        ? pixels(name.slice(1, -1))
        : (radii[name] ?? Number.NaN);
    };
    const paddingOf = (utility: string | null) => {
      const value = utility?.slice(2) ?? "";
      if (value === "px") {
        return 1;
      }
      return value.startsWith("[")
        ? pixels(value.slice(1, -1))
        : Number(value || Number.NaN) * step;
    };
    const named = (radius: number) => {
      const name = Object.keys(radii).find(
        (candidate) => candidate !== "none" && radii[candidate] === radius,
      );
      if (name === undefined) {
        return `rounded-[${radius}px]`;
      }
      return name ? `rounded-${name}` : "rounded";
    };
    return {
      JSXElement(node: Node) {
        const children = childElements(node);
        const opening = node.openingElement;
        const inner = children?.[0]?.openingElement;
        if (!opening || !inner || children?.length !== 1) {
          return;
        }
        const outside = certainClasses(opening, functions);
        const inside = certainClasses(inner, functions);
        if (!outside || !inside) {
          return;
        }
        const rounded = only(outside, ROUNDED);
        const padded = only(outside, PADDING);
        const nested = only(inside, ROUNDED);
        const border = outside
          .map((token) => BORDER.exec(utilityOf(token)))
          .find(Boolean);
        const edge = border ? Number(border[1] ?? 1) : 0;
        if (
          !rounded ||
          !padded?.startsWith("p-") ||
          !nested ||
          outside.some((token) => SPREAD.test(utilityOf(token))) ||
          inside.some((token) => OFF_EDGE.test(utilityOf(token)))
        ) {
          return;
        }
        const outer = radiusOf(rounded);
        const padding = paddingOf(padded);
        const written = radiusOf(nested);
        const expected = outer - padding - edge;
        if (
          !Number.isFinite(expected) ||
          !Number.isFinite(written) ||
          padding <= 0 ||
          padding > WIDEST_PADDING ||
          expected <= 0 ||
          written === expected ||
          written === outer - padding
        ) {
          return;
        }
        report({
          message: `${nested} on <${elementName(elementOf(inner))}> is not concentric with ${rounded} ${padded} around it. The outer radius is ${outer}px and the padding ${padding}px${edge ? `, with a ${edge}px border` : ""}, so the inner radius is ${expected}px: ${named(expected)}.`,
          node: inner,
        });
      },
    };
  },
);
