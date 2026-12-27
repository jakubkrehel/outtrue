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

function fixedPaints(svg: Node, functions: string[]) {
  const paints = new Map<Node, { key: string; value: string }>();
  let pigment: string | undefined;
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
    // A line has no interior. Other shapes keep SVG's implicit black fill
    // even when a stroke is set, so require a known fill on those shapes.
    const line = tagOf(node) === "line";
    if (children.length || (!line && !ink.fill)) return false;
    for (const [key, attr] of Object.entries(ink)) {
      if (!attr || (line && key === "fill") || paints.has(attr)) continue;
      const value = textOf(attr);
      if (value === "none") continue;
      const color = value && parseColor(value);
      if (!color || color.alpha !== 1) return false;
      const id = JSON.stringify(color);
      if (pigment !== undefined && pigment !== id) return false;
      pigment = id;
      paints.set(attr, { key, value });
    }
    return true;
  }
  if (!visit(svg)) return null;
  const first = paints.entries().next().value;
  if (!first) return null;
  const [attr, { key, value }] = first;
  const both = [...paints.values()].some((paint) => paint.key !== key);
  const subject = both
    ? "A fixed fill and stroke keep"
    : `${key}="${value}" keeps`;
  const fix = both
    ? 'fill="currentColor" and stroke="currentColor"'
    : `${key}="currentColor"`;
  return { attr, subject, fix };
}

export const iconCurrentColor = markupRule(
  { functions: list(CLASS_FUNCTIONS), spacing: number(4) },
  ({ file, options: { functions, spacing }, report }) => ({
    JSXOpeningElement(node) {
      if (tagOf(node) !== "svg" || isMerged(node)) return;
      const classes = certainClasses(node, functions);
      if (!classes || !isIcon(node, file, classes, spacing)) return;
      const paint = fixedPaints(node, functions);
      if (paint)
        report({
          message: `${paint.subject} this icon from following the text color. Use ${paint.fix} on the icon’s painted shapes.`,
          node: paint.attr,
        });
    },
  }),
);
