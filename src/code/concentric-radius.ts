import { statSync } from "node:fs";
import { join } from "node:path";

import { elementName, elementOf, type Node } from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  moduleConstants,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import { childElements, writtenClasses } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";
import { stylesheets } from "../rules/known-tokens.ts";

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

function pixels(value: string) {
  const [, amount = "", unit] =
    /^(-?\d*\.?\d+)(px|rem)$/.exec(value.trim()) ?? [];
  return unit ? Number(amount) * (unit === "rem" ? 16 : 1) : Number.NaN;
}

const scales = new Map<
  string,
  { radii: Record<string, number>; step: number }
>();

function scaleOf(cwd: string, files: string[], spacing: number) {
  const sheets = stylesheets(files.map((file) => join(cwd, file)));
  const key = [
    spacing,
    ...[...sheets.keys()].map((path) => `${path}:${statSync(path).mtimeMs}`),
  ].join("\n");
  const cached = scales.get(key);
  if (cached) {
    return cached;
  }
  const scale = { radii: { ...RADII }, step: spacing };
  for (const css of sheets.values()) {
    for (const [, name = "", value = ""] of css.matchAll(THEME_RADIUS)) {
      scale.radii[name] = pixels(value);
    }
    const [, step] = THEME_SPACING.exec(css) ?? [];
    if (step !== undefined) {
      scale.step = pixels(step);
    }
  }
  scales.set(key, scale);
  return scale;
}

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

export const concentricRadius = ratcheted<{
  functions?: string[];
  spacing?: number;
  theme?: string[];
}>(
  {
    functions: { items: { type: "string" }, type: "array" },
    spacing: { type: "number" },
    theme: { items: { type: "string" }, type: "array" },
  },
  (
    _file,
    {
      functions = CLASS_FUNCTIONS,
      spacing = 4,
      theme = ["src/app/globals.css"],
    },
    report,
    { root },
  ): Visitor => {
    const { radii, step } = scaleOf(root, theme, spacing);
    let constants = new Map<string, Node>();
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
        const outside = writtenClasses(opening, constants, functions, true);
        const inside = writtenClasses(inner, constants, functions, true);
        if (!outside || !inside) {
          return;
        }
        const rounded = only(outside, /^rounded(?:-|$)/);
        const padded = only(outside, PADDING);
        const nested = only(inside, /^rounded(?:-|$)/);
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
      Program(program: Node) {
        constants = moduleConstants(program);
      },
    };
  },
);
