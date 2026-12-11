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
} from "../lib/elements.ts";
import { list, number } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindMajor } from "../lib/tailwind.ts";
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
  ...["Top", "Right", "Bottom", "Left", "Block", "Inline"].flatMap((side) => [
    `padding${side}`,
    `border${side}`,
    `border${side}Width`,
  ]),
]);

const WIDEST_PADDING = 8;

function only(tokens: string[], pattern: RegExp, absent: string | null = null) {
  const matches = tokens.filter((token) => pattern.test(utilityOf(token)));
  if (!matches.length) return absent;
  const [token] = matches;
  return matches.length === 1 && token && variantsOf(token).length === 0
    ? utilityOf(token)
    : null;
}

export const concentricRadius = ratcheted(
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
        const border = only(outside, BORDER, "border-0");
        if (
          !rounded ||
          !padded?.startsWith("p-") ||
          !nested ||
          !border ||
          styleSets(opening, INSET) ||
          styleSets(inner, RADIUS) ||
          outside.some((token) => OTHER_BORDER.test(utilityOf(token))) ||
          outside.some((token) => SPREAD.test(utilityOf(token))) ||
          inside.some((token) => OFF_EDGE.test(utilityOf(token)))
        ) {
          return;
        }
        const edge = Number(BORDER.exec(border)?.[1] ?? 1);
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
