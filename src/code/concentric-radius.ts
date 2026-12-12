import { elementName, elementOf, type Node, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import {
  certainClasses,
  childElements,
  writtenClasses,
} from "../lib/elements.ts";
import { list, number } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { themed } from "../lib/theme.ts";
import { pixels, sizePixels } from "../lib/values.ts";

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

const GRID = /^(?:inline-)?grid$/;

const FLEX = /^(?:inline-)?flex$/;

const REVERSED = /^(?:flex-(?:row|col|wrap)-reverse|grid-flow-.+)$/;

const OFF_CORNER =
  /^(?:m[xytrblse]?-.+|absolute|fixed|sticky|self-.+|justify-self-.+|place-self-.+|order-.+|(?:col|row)-(?:start|end|span)-.+)$/;

const PLACED = /^(?:order-.+|(?:col|row)-(?:start|end|span)-.+)$/;

const BOUNDED = /^(?:min|max)-h-.+$/;

const SIDES: Record<string, ("bottom" | "left" | "top")[]> = {
  p: ["top", "bottom", "left"],
  pb: ["bottom"],
  pl: ["left"],
  ps: ["left"],
  pt: ["top"],
  px: ["left"],
  py: ["top", "bottom"],
};

const NARROWEST_FIRST = ["p", "px", "py", "pt", "pb", "pl", "ps"];

const plain = (tokens: string[], pattern: RegExp) =>
  tokens.some(
    (token) => variantsOf(token).length === 0 && pattern.test(utilityOf(token)),
  );

const any = (tokens: string[], pattern: RegExp) =>
  tokens.some((token) => pattern.test(utilityOf(token)));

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
      const value = utility?.slice(utility.indexOf("-") + 1) ?? "";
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
    const sidesOf = (tokens: string[]) => {
      const padding = tokens.filter((token) => PADDING.test(utilityOf(token)));
      if (padding.some((token) => variantsOf(token).length > 0)) {
        return null;
      }
      const written = padding.map((token) => utilityOf(token));
      if (
        written.filter((utility) => /^p[ls]-/.test(utility)).length > 1 ||
        new Set(written.map((utility) => utility.split("-")[0])).size !==
          written.length
      ) {
        return null;
      }
      const sides = { bottom: 0, left: 0, top: 0 };
      const from = { bottom: "", left: "", top: "" };
      for (const root of NARROWEST_FIRST) {
        const utility = written.find((candidate) =>
          candidate.startsWith(`${root}-`),
        );
        for (const side of utility ? (SIDES[root] ?? []) : []) {
          sides[side] = paddingOf(utility ?? null);
          from[side] = utility ?? "";
        }
      }
      return { ...sides, from };
    };
    const lengthOf = (tokens: string[], axis: "h" | "w") => {
      const size = only(tokens, /^size-/);
      const side = only(tokens, new RegExp(`^${axis}-`));
      if (any(tokens, new RegExp(`^(?:size|${axis})-`)) && !(size ?? side)) {
        return Number.NaN;
      }
      const utility = side ?? size;
      return utility
        ? sizePixels(utility.slice(utility.indexOf("-") + 1), step)
        : Number.NaN;
    };
    const stepped = (length: number) =>
      Number.isInteger((length / step) * 2)
        ? String(length / step)
        : `[${length}px]`;
    const corner = (
      inner: Node,
      siblings: Node[],
      outside: string[],
      inside: string[],
      rounded: string,
      nested: string,
      edge: number,
    ) => {
      const flex = plain(outside, FLEX);
      const sides = sidesOf(outside);
      const spread = outside.filter((token) => SPREAD.test(utilityOf(token)));
      if (
        !(flex || plain(outside, GRID)) ||
        !sides ||
        any(outside, REVERSED) ||
        any(inside, OFF_CORNER) ||
        siblings.some((sibling) => {
          const written = sibling.openingElement
            ? writtenClasses(sibling.openingElement, functions)
            : [];
          return !written || any(written, PLACED);
        })
      ) {
        return;
      }
      let { top } = sides;
      if (spread.length > 0) {
        if (
          !flex ||
          spread.length > 1 ||
          spread[0] !== "items-center" ||
          any(outside, /^flex-col$/) ||
          any(outside, BOUNDED) ||
          any(inside, BOUNDED)
        ) {
          return;
        }
        const free =
          lengthOf(outside, "h") -
          2 * edge -
          sides.top -
          sides.bottom -
          lengthOf(inside, "h");
        if (!(free >= 0)) {
          return;
        }
        top += free / 2;
      }
      const { left } = sides;
      const outer = radiusOf(rounded);
      const written = radiusOf(nested);
      if (
        !Number.isFinite(outer) ||
        !Number.isFinite(written) ||
        !(top > 0 && top <= WIDEST_PADDING) ||
        !(left > 0 && left <= WIDEST_PADDING)
      ) {
        return;
      }
      const name = elementName(elementOf(inner));
      if (top !== left) {
        if (
          Number.isFinite(lengthOf(inside, "h")) &&
          Number.isFinite(lengthOf(inside, "w"))
        ) {
          report({
            message: `<${name}> sits ${left}px from the left edge of ${rounded} around it and ${top}px from the top, so no radius on it is concentric. Give it the same space on both sides: ${sides.from.left.startsWith("ps-") ? "ps" : "pl"}-${stepped(top)}.`,
            node: inner,
          });
        }
        return;
      }
      const expected = outer - left - edge;
      if (expected <= 0 || written === expected || written === outer - left) {
        return;
      }
      const padded = [...new Set([sides.from.top, sides.from.left])]
        .filter(Boolean)
        .join(" ");
      report({
        message: `${nested} on <${name}> is not concentric with ${rounded} ${padded} around it. The outer radius is ${outer}px and the space to its corner ${left}px${edge ? `, with a ${edge}px border` : ""}, so the inner radius is ${expected}px: ${named(expected)}.`,
        node: inner,
      });
    };
    return {
      JSXElement(node: Node) {
        const children = childElements(node);
        const opening = node.openingElement;
        const inner = children?.[0]?.openingElement;
        if (!opening || !inner) {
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
        if (!rounded || !nested) {
          return;
        }
        if (
          children?.length !== 1 ||
          !padded?.startsWith("p-") ||
          outside.some((token) => SPREAD.test(utilityOf(token))) ||
          inside.some((token) => OFF_EDGE.test(utilityOf(token)))
        ) {
          corner(
            inner,
            children?.slice(1) ?? [],
            outside,
            inside,
            rounded,
            nested,
            edge,
          );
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
