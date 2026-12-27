import { nameOf, type Node, openingOf } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf } from "../lib/classes.ts";
import {
  attributeOf,
  certainClasses,
  childElements,
  expressionOf,
  isMerged,
  tagOf,
  textOf,
} from "../lib/elements.ts";
import { list, number } from "../lib/options.ts";
import { parseColor } from "../lib/palette.ts";
import { markupRule } from "../lib/template.ts";
import { sizePixels } from "../lib/values.ts";

const ART = /logo|brand|illustration|wordmark|avatar|flag|emoji/i;
const SHAPE = /^(?:g|path|circle|rect|line|polyline|polygon|ellipse)$/;

function isIcon(node: Node, file: string, classes: string[], spacing: number) {
  let name = "";
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (
      parent.id &&
      /^(?:VariableDeclarator|FunctionDeclaration|FunctionExpression)$/.test(
        parent.type,
      )
    ) {
      name = nameOf(parent.id) ?? "";
      break;
    }
  }
  if (
    [
      file,
      name,
      ...classes,
      ...["aria-label", "id", "title"].map(
        (key) => textOf(attributeOf(node, key)) ?? "",
      ),
    ].some((value) => ART.test(value))
  )
    return false;
  const sizes: number[] = [];
  for (const key of ["width", "height"]) {
    const attr = attributeOf(node, key);
    if (attr)
      sizes.push(
        Number(textOf(attr)?.replace(/px$/, "") ?? expressionOf(attr)?.value),
      );
  }
  for (const token of classes) {
    const size = /^(?:size|w|h)-(.+)$/.exec(utilityOf(token))?.[1];
    if (size) sizes.push(sizePixels(size, spacing));
  }
  if (sizes.length) return sizes.every((px) => px > 0 && px <= 32);
  return /Icon$|^Icon[A-Z]/.test(name) || /(?:^|\/)icons?\//i.test(file);
}

function fixedPaint(svg: Node, functions: string[]) {
  const paints = new Map<string, { attr: Node; key: string; value: string }>();
  function visit(node: Node, fill?: Node, stroke?: Node): boolean {
    const classes = certainClasses(node, functions);
    if (
      !node.parent ||
      !classes ||
      classes.some((token) =>
        /^(?:fill-|stroke-(?![0-9])|\[)/.test(utilityOf(token)),
      ) ||
      ["style", "mask", "filter", "clipPath", "color"].some((key) =>
        attributeOf(node, key),
      )
    )
      return false;
    const children = childElements(node.parent);
    if (!children) return false;
    const ink = {
      fill: attributeOf(node, "fill") ?? fill,
      stroke: attributeOf(node, "stroke") ?? stroke,
    };
    if (node === svg || tagOf(node) === "g") {
      return (
        children.length > 0 &&
        children.every((child) => {
          const opening = openingOf(child);
          return (
            !!opening &&
            SHAPE.test(tagOf(opening) ?? "") &&
            visit(opening, ink.fill, ink.stroke)
          );
        })
      );
    }
    // A stroke leaves the default black fill in place. Only a line has no interior.
    const strokeOnly = tagOf(node) === "line" && ink.stroke;
    if (children.length || (!ink.fill && !strokeOnly)) return false;
    for (const [key, attr] of Object.entries(ink)) {
      if (!attr) continue;
      const value = textOf(attr);
      if (value === "none") continue;
      const color = value && parseColor(value);
      if (!color || color.alpha !== 1) return false;
      const id = JSON.stringify(color);
      if (!paints.has(id)) paints.set(id, { attr, key, value });
    }
    return true;
  }
  return visit(svg) && paints.size === 1 ? paints.values().next().value : null;
}

export const iconCurrentColor = markupRule(
  { functions: list(CLASS_FUNCTIONS), spacing: number(4) },
  ({ file, options: { functions, spacing }, report }) => ({
    JSXOpeningElement(node) {
      if (tagOf(node) !== "svg" || isMerged(node)) return;
      const classes = certainClasses(node, functions);
      if (!classes || !isIcon(node, file, classes, spacing)) return;
      const paint = fixedPaint(node, functions);
      if (paint)
        report({
          message: `${paint.key}="${paint.value}" keeps this icon from following the text color. Use ${paint.key}="currentColor" on the icon’s painted shapes.`,
          node: paint.attr,
        });
    },
  }),
);
