import { type Node, openingOf } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import {
  isControl,
  layoutClasses,
  lengthOf,
  siblingsOf,
} from "../lib/control-layout.ts";
import { attributeOf, describe, isOn, tagOf } from "../lib/elements.ts";
import { displayOf, isFlex } from "../lib/flex.ts";
import { list, number } from "../lib/options.ts";
import { markupRule } from "../lib/template.ts";

const MOVED =
  /^(?:m[xytrblse]?-|order-|absolute$|fixed$|sticky$|inset-|top-|bottom-|start-|end-|left-|right-|self-|overflow-|pointer-events-|border(?:$|-[xytrblse]?-?(?:\d|\[)))/;

function dimension(tokens: string[], axis: string, spacing: number) {
  const side = axis === "x" ? "w-" : "h-";
  const values = tokens.filter(
    (token) =>
      /^(?:min-|max-)?size-/.test(utilityOf(token)) ||
      utilityOf(token).startsWith(side),
  );
  const [value] = values;
  return values.length === 1 && value && !variantsOf(value).length
    ? lengthOf(value.replace(/^(?:[wh]|size)-/, ""), spacing)
    : Number.NaN;
}

function extension(
  tokens: string[],
  base: string[],
  axis: string,
  spacing: number,
) {
  if (
    !tokens.includes("absolute") ||
    tokens.some((token) =>
      /^(?:pointer-events-none|content-none|hidden|invisible|static|relative|fixed|sticky|-z-.+|-?m[xytrblse]?-.+|max-.+|min-.+)$/.test(
        token,
      ),
    )
  )
    return 0;
  // min-hit-area centers a larger pseudo-element over a small control.
  if (
    tokens.includes("top-1/2") &&
    tokens.includes("left-1/2") &&
    (tokens.includes("-translate-1/2") ||
      (tokens.includes("-translate-x-1/2") &&
        tokens.includes("-translate-y-1/2"))) &&
    !tokens.some((token) =>
      /^-?(?:inset|bottom|right|start|end)-/.test(token),
    ) &&
    !base.some((token) =>
      /^(?:min-|max-|p[xytrblse]?-|grow|flex-|basis-)/.test(utilityOf(token)),
    )
  ) {
    const diff =
      dimension(tokens, axis, spacing) - dimension(base, axis, spacing);
    return diff > 0 ? diff / 2 : 0;
  }
  if (
    tokens.some((token) =>
      /^-?(?:top|right|bottom|left|start|end|translate|scale|w|h|size)-/.test(
        token,
      ),
    )
  )
    return 0;
  const insets = tokens.filter(
    (token) =>
      /^-?inset-/.test(token) &&
      !token.includes(axis === "x" ? "inset-y-" : "inset-x-"),
  );
  const [inset] = insets;
  if (!inset || insets.length !== 1) return 0;
  // An empty layer with only inset-x can have zero height, and vice versa.
  const cross = axis === "x" ? "y" : "x";
  if (
    inset.includes(`inset-${axis}-`) &&
    !tokens.some(
      (token) =>
        token === `inset-${cross}-0` || token.startsWith(`-inset-${cross}-`),
    )
  )
    return 0;
  const [, value, px] =
    /^-inset-(?:[xy]-)?(.+)$|^inset-(?:[xy]-)?\[-([\d.]+)px\]$/.exec(inset) ??
    [];
  return value ? lengthOf(value, spacing) : Number(px ?? 0);
}

function reach(
  opening: Node,
  axis: string,
  spacing: number,
  functions: string[],
) {
  if (!isControl(opening) || isOn(attributeOf(opening, "disabled")))
    return null;
  const classes = layoutClasses(opening, functions);
  if (!classes) return null;
  const base = classes.filter(
    (token) =>
      !variantsOf(token).some((part) => part === "after" || part === "before"),
  );
  if (base.some((token) => MOVED.test(utilityOf(token)))) return null;
  if (!base.includes("relative")) return 0;
  const outsets = ["before", "after"].map((part) => {
    const tokens = classes.filter((token) => variantsOf(token).includes(part));
    if (
      tokens.some(
        (token) =>
          !token.startsWith(part + ":") || variantsOf(token).length !== 1,
      )
    )
      return 0;
    return extension(
      tokens.map((token) => token.slice(part.length + 1)),
      base,
      axis,
      spacing,
    );
  });
  for (const child of opening.parent?.children ?? []) {
    const span = openingOf(child);
    if (span && tagOf(span) === "span") {
      const tokens = layoutClasses(span, functions);
      if (tokens?.every((token) => variantsOf(token).length === 0))
        outsets.push(extension(tokens, base, axis, spacing));
    }
  }
  return Math.max(...outsets);
}

export const noOverlappingHitAreas = markupRule(
  { functions: list(CLASS_FUNCTIONS), spacing: number(4) },
  ({ options: { functions, spacing }, report }) => ({
    JSXOpeningElement(node) {
      if (!node.parent || !tagOf(node) || spacing <= 0) return;
      const siblings = siblingsOf(node.parent);
      if (!siblings || siblings.length < 2 || !siblings.some(isControl)) return;
      const classes = layoutClasses(node, functions);
      if (
        !classes ||
        !isFlex(displayOf(node, classes)) ||
        classes.some(
          (token) =>
            /^(?:flex-wrap|space-|divide-|justify-(?:between|around|evenly)|items-(?:baseline|end-safe))/.test(
              utilityOf(token),
            ) ||
            (variantsOf(token).length > 0 &&
              /^(?:gap-|flex|inline-flex)/.test(utilityOf(token))),
        )
      )
        return;
      const axis = classes.some((token) =>
        /^flex-col(?:-reverse)?$/.test(token),
      )
        ? "y"
        : "x";
      const gaps = classes.filter(
        (token) =>
          token.startsWith("gap-") &&
          !token.startsWith(axis === "x" ? "gap-y-" : "gap-x-"),
      );
      if (gaps.length > 1) return;
      const gap = lengthOf(
        gaps[0]?.replace(/^gap-(?:[xy]-)?/, "") ?? "0",
        spacing,
      );
      if (!Number.isFinite(gap)) return;
      let previous: number | null = null;
      for (const sibling of siblings) {
        const next = reach(sibling, axis, spacing, functions);
        if (previous !== null && next !== null && previous + next > gap) {
          const needed = previous + next;
          report({
            message: `The hit area of ${describe(sibling)} overlaps its neighbor by ${needed - gap}px. Leave ${needed}px between the controls or reduce the ${axis === "x" ? "horizontal" : "vertical"} insets.`,
            node: sibling,
          });
        }
        previous = next;
      }
    },
  }),
);
