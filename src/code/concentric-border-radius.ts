import { existsSync } from "node:fs";
import { join } from "node:path";

import { type Node, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import { themeOf } from "../lib/css.ts";
import {
  certainClasses,
  childElements,
  describe,
  styleSets,
  writtenClasses,
} from "../lib/elements.ts";
import { list, number } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindMajor } from "../lib/tailwind.ts";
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

const CONFIGS = ["js", "cjs", "mjs", "ts"].map(
  (extension) => `tailwind.config.${extension}`,
);

const NAMED_RADIUS = /^--radius-([\w-]+)$/;

const BASE_STEPS =
  /^(?:var\(--radius\)|calc\(\s*var\(--radius\)\s*([-+*])\s*(\d*\.?\d+)(px)?\s*\))$/;

const SPACING_STEPS =
  /^(?:--spacing\(\s*(\d*\.?\d+)\s*\)|calc\(\s*var\(--spacing\)\s*\*\s*(\d*\.?\d+)\s*\))$/;

function round(value: number) {
  return Math.round(value * 1000) / 1000;
}

// A value set inside a class, or set twice, differs from one element to another, so it reads as unknown.
const scaleOf = themed((sheets, spacing: number) => {
  const { config, declared, scoped } = themeOf(sheets);
  const single = (property: string) => {
    const values = new Set(
      (declared.get(property) ?? []).map(({ value }) => value),
    );
    const [value] = values;
    return scoped.has(property) || values.size > 1 ? null : value;
  };
  const themeStep = single("--spacing");
  const step =
    themeStep === undefined
      ? spacing
      : themeStep === null
        ? Number.NaN
        : pixels(themeStep);
  const declaredBase = single("--radius");
  const base = declaredBase ? pixels(declaredBase) : Number.NaN;
  const fromBase = (value: string) => {
    const [matched, operator, amount = "", unit] = BASE_STEPS.exec(value) ?? [];
    if (matched === undefined) {
      return pixels(value);
    }
    if (operator === undefined) {
      return base;
    }
    if (operator === "*") {
      return unit ? Number.NaN : base * Number(amount);
    }
    if (!unit) {
      return Number.NaN;
    }
    return operator === "+" ? base + Number(amount) : base - Number(amount);
  };
  const reset = ["--*", "--radius-*"].some((key) =>
    declared.get(key)?.some(({ theme, value }) => theme && value === "initial"),
  );
  const radii: Record<string, number> = reset ? { none: 0 } : { ...RADII };
  if (declared.get("--radius")?.some(({ theme }) => theme)) {
    radii[""] = round(base);
  }
  for (const property of new Set([...declared.keys(), ...scoped])) {
    const [, name] = NAMED_RADIUS.exec(property) ?? [];
    if (name === undefined) {
      continue;
    }
    const value = single(property) ?? "";
    const [, called, multiplied] = SPACING_STEPS.exec(value) ?? [];
    const steps = called ?? multiplied;
    radii[name] = round(
      steps === undefined ? fromBase(value) : Number(steps) * step,
    );
  }
  return { legacy: config, radii, step };
});

const ROUNDED = /^rounded(?:-(.+))?$/;

const PADDING = /^p[xytrblse]?-/;

const OFF_EDGE =
  /^(?:m[xytrblse]?-.+|absolute|fixed|sticky|self-.+|justify-self-.+|place-self-.+|(?:w|h|size|max-w|max-h)-(?!full$).+)$/;

const SPREAD =
  /^(?:(?:items|justify|content|place-items|place-content)-(?!stretch$|start$|normal$).+)$/;

const BORDER = /^border(?:-(\d+))?$/;
const OTHER_BORDER = /^border-(?:[xytrblse](?:-|$)|\[|\(|none$|hidden$)/;
const RADIUS = new Set([
  "borderRadius",
  "borderTopLeftRadius",
  "borderTopRightRadius",
  "borderBottomLeftRadius",
  "borderBottomRightRadius",
]);
const INSET = new Set([
  ...RADIUS,
  "border",
  "borderWidth",
  "padding",
  "paddingInlineStart",
  "paddingInlineEnd",
  "paddingBlockStart",
  "paddingBlockEnd",
  ...["Top", "Right", "Bottom", "Left", "Block", "Inline"].flatMap((side) => [
    `padding${side}`,
    `border${side}`,
    `border${side}Width`,
  ]),
]);

const WIDEST_PADDING = 16;

const WIDEST_UNEVEN = 8;

const GRID = /^(?:inline-)?grid$/;

const FLEX = /^(?:inline-)?flex$/;

const REVERSED = /^(?:flex-(?:row|col|wrap)-reverse|grid-flow-.+)$/;

const OFF_CORNER =
  /^(?:m[xytrblse]?-.+|absolute|fixed|sticky|self-.+|justify-self-.+|place-self-.+|order-.+|(?:col|row)-(?:start|end|span)-.+)$/;

const PLACED = /^(?:order-.+|(?:col|row)-(?:start|end|span)-.+)$/;

const ORDER = new Set([
  "order",
  "gridArea",
  "gridColumn",
  "gridRow",
  "gridColumnStart",
  "gridRowStart",
]);
const POSITION = new Set([
  ...ORDER,
  "position",
  "alignSelf",
  "justifySelf",
  "placeSelf",
  "transform",
  "translate",
  "margin",
  "marginLeft",
  "marginTop",
  "marginInline",
  "marginBlock",
  "marginInlineStart",
  "marginBlockStart",
]);
const LAYOUT = new Set([
  "display",
  "flexDirection",
  "flexWrap",
  "justifyContent",
  "alignItems",
  "placeItems",
  "gridAutoFlow",
  "direction",
]);
const HEIGHT = new Set(["height", "maxHeight", "minHeight", "blockSize"]);
const BOUNDED = /^(?:min|max)-h-.+$/;

const SIDES: Record<string, ("bottom" | "left" | "top")[]> = {
  p: ["top", "bottom", "left"],
  px: ["left"],
  py: ["top", "bottom"],
  pt: ["top"],
  pb: ["bottom"],
  pl: ["left"],
  ps: ["left"],
};

const plain = (tokens: string[], pattern: RegExp) =>
  tokens.some(
    (token) => variantsOf(token).length === 0 && pattern.test(utilityOf(token)),
  );

const any = (tokens: string[], pattern: RegExp) =>
  tokens.some((token) => pattern.test(utilityOf(token)));

function only(tokens: string[], pattern: RegExp, absent: string | null = null) {
  const matches = tokens.filter((token) => pattern.test(utilityOf(token)));
  if (!matches.length) return absent;
  const [token] = matches;
  return matches.length === 1 && token && variantsOf(token).length === 0
    ? utilityOf(token)
    : null;
}

export const concentricBorderRadius = ratcheted(
  { functions: list(CLASS_FUNCTIONS), spacing: number(4), theme: list() },
  ({
    file,
    options: { functions, spacing, theme },
    project,
    report,
  }): Visitor => {
    const scale = scaleOf(project, theme, spacing, file);
    const { step } = scale;
    const major = tailwindMajor(join(project.root, file)) ?? 0;
    const radii =
      scale.legacy ||
      (major > 0 && major < 4) ||
      CONFIGS.some((config) => existsSync(join(project.root, config)))
        ? { none: 0 }
        : scale.radii;
    const radiusOf = (utility: string | null) => {
      const [matched, name = ""] = ROUNDED.exec(utility ?? "") ?? [];
      if (matched === undefined) {
        return Number.NaN;
      }
      return name.startsWith("[")
        ? pixels(name.slice(1, -1))
        : (radii[name] ?? Number.NaN);
    };
    const paddingOf = (utility: string) => {
      const value = utility.slice(utility.indexOf("-") + 1);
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
      for (const [root, affected] of Object.entries(SIDES)) {
        const utility = written.find((candidate) =>
          candidate.startsWith(`${root}-`),
        );
        if (!utility) continue;
        for (const side of affected) {
          sides[side] = paddingOf(utility);
          from[side] = utility;
        }
      }
      return { ...sides, from };
    };
    const lengthOf = (tokens: string[], axis: "h" | "w") => {
      const utility = only(tokens, new RegExp(`^(?:size|${axis})-`));
      return utility
        ? sizePixels(utility.slice(utility.indexOf("-") + 1), step)
        : Number.NaN;
    };
    const stepped = (length: number) =>
      Number.isInteger((length / step) * 2)
        ? String(length / step)
        : `[${length}px]`;
    const corner = (
      opening: Node,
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
        styleSets(opening, LAYOUT) ||
        any(inside, OFF_CORNER) ||
        siblings.some((sibling) => {
          const written = sibling.openingElement
            ? writtenClasses(sibling.openingElement, functions)
            : [];
          return (
            !written ||
            any(written, PLACED) ||
            (!!sibling.openingElement &&
              styleSets(sibling.openingElement, ORDER))
          );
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
          any(inside, BOUNDED) ||
          styleSets(opening, HEIGHT) ||
          styleSets(inner, HEIGHT)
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
      const outer = round(radiusOf(rounded));
      const written = round(radiusOf(nested));
      if (
        !Number.isFinite(outer) ||
        !Number.isFinite(written) ||
        !(top > 0 && top <= WIDEST_PADDING) ||
        !(left > 0 && left <= WIDEST_PADDING)
      ) {
        return;
      }
      if (top !== left) {
        if (
          Math.max(top, left) <= WIDEST_UNEVEN &&
          Number.isFinite(lengthOf(inside, "h")) &&
          Number.isFinite(lengthOf(inside, "w"))
        ) {
          report({
            message: `${describe(inner)} sits ${left}px from the left edge of ${rounded} around it and ${top}px from the top, so no radius on it is concentric. Give it the same space on both sides: ${sides.from.left.startsWith("ps-") ? "ps" : "pl"}-${stepped(top)}.`,
            node: inner,
          });
        }
        return;
      }
      const expected = round(outer - left - edge);
      if (
        expected <= 0 ||
        written === expected ||
        written === round(outer - left)
      ) {
        return;
      }
      const padded = [...new Set([sides.from.top, sides.from.left])]
        .filter(Boolean)
        .join(" ");
      report({
        message: `${nested} on ${describe(inner)} is not concentric with ${rounded} ${padded} around it. The outer radius is ${outer}px and the space to its corner ${left}px${edge ? `, with a ${edge}px border` : ""}, so the inner radius is ${expected}px: ${named(expected)}.`,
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
        const border = only(outside, BORDER, "border-0");
        if (
          !rounded ||
          !nested ||
          !border ||
          styleSets(opening, INSET) ||
          styleSets(inner, RADIUS) ||
          styleSets(inner, POSITION) ||
          any(inside, /^(?:hidden|contents|translate-.+)$/) ||
          any(outside, OTHER_BORDER)
        ) {
          return;
        }
        const edge = Number(BORDER.exec(border)?.[1] ?? 1);
        if (
          children.length !== 1 ||
          !padded?.startsWith("p-") ||
          any(outside, SPREAD) ||
          any(inside, OFF_EDGE)
        ) {
          corner(
            opening,
            inner,
            children.slice(1),
            outside,
            inside,
            rounded,
            nested,
            edge,
          );
          return;
        }
        const outer = round(radiusOf(rounded));
        const padding = round(paddingOf(padded));
        const written = round(radiusOf(nested));
        const expected = round(outer - padding - edge);
        if (
          !Number.isFinite(expected) ||
          !Number.isFinite(written) ||
          padding <= 0 ||
          padding > WIDEST_PADDING ||
          expected <= 0 ||
          written === expected ||
          written === round(outer - padding)
        ) {
          return;
        }
        report({
          message: `${nested} on ${describe(inner)} is not concentric with ${rounded} ${padded} around it. The outer radius is ${outer}px and the padding ${padding}px${edge ? `, with a ${edge}px border` : ""}, so the inner radius is ${expected}px: ${named(expected)}.`,
          node: inner,
        });
      },
    };
  },
);
