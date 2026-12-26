import { isShadowed } from "../lib/bindings.ts";
import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";

import {
  cookedOf,
  elementOf,
  nameOf,
  type Node,
  type Visitor,
} from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import {
  attributeOf,
  certainClasses,
  expressionOf,
  hasSpread,
  styleSets,
  tagOf,
  textOf,
} from "../lib/elements.ts";
import { isDefault, localsOf, sourceOf } from "../lib/imports.ts";
import { list, number } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { sizePixels } from "../lib/values.ts";

const SHAPE = /^(?:(?:min|max)-)?(?:w|h|size)-|^aspect-|^scale-/;

const SIDE = /^(w|h|size)-(.+)$/;

const RESIZED = new Set([
  "aspectRatio",
  "blockSize",
  "height",
  "inlineSize",
  "minBlockSize",
  "minHeight",
  "minInlineSize",
  "minWidth",
  "scale",
  "transform",
  "width",
  "zoom",
]);

const POSITIONED = new Set(["absolute", "fixed", "relative", "sticky"]);

const ACROSS = /^(?:(?:min|max)-)?(?:w|size)-/;

const BOX = /^(?:w|size)-(.+)$/;

const SVG = /\.svg(?:[?#]|$)/;

const AS_IS = /^(?:data|blob):|\.svg(?:[?#]|$)/;

const CONFIGS = ["js", "mjs", "cjs", "ts", "mts"].map(
  (extension) => `next.config.${extension}`,
);

const UNOPTIMIZED = /\bunoptimized\b(?!\s*:\s*false\b)/;

function optimizes(root: string, file: string) {
  for (let folder = file; folder !== posix.dirname(folder);) {
    folder = posix.dirname(folder);
    for (const name of CONFIGS) {
      const path = join(root, folder, name);
      if (existsSync(path)) {
        return !UNOPTIMIZED.test(readFileSync(path, "utf8"));
      }
    }
  }
  return true;
}

function servedAsIs(src: Node | undefined, svgs: Set<string>) {
  const held = expressionOf(src);
  if (held?.type === "Identifier") {
    return svgs.has(nameOf(held) ?? "");
  }
  const text =
    held?.type === "TemplateLiteral"
      ? (held.quasis ?? []).map((quasi) => cookedOf(quasi) ?? "").join("*")
      : (textOf(src) ?? "");
  return AS_IS.test(text);
}

function boxWidth(opening: Node, functions: string[], spacing: number) {
  const holder = opening.parent?.parent;
  const box = holder?.type === "JSXElement" ? holder.openingElement : undefined;
  const classes = box && tagOf(box) ? certainClasses(box, functions) : null;
  const across = (classes ?? []).filter((token) =>
    ACROSS.test(utilityOf(token)),
  );
  const [only] = across;
  if (
    !classes?.some(
      (token) =>
        variantsOf(token).length === 0 && POSITIONED.has(utilityOf(token)),
    ) ||
    across.length !== 1 ||
    !only ||
    variantsOf(only).length > 0
  ) {
    return Number.NaN;
  }
  const [, value = ""] = BOX.exec(utilityOf(only)) ?? [];
  return sizePixels(value, spacing);
}

function numberOf(opening: Node, name: string) {
  const held = expressionOf(attributeOf(opening, name));
  return held?.type === "Literal" ? Number(held.value) : Number.NaN;
}

export const sizedNextImage = ratcheted(
  { functions: list(CLASS_FUNCTIONS), spacing: number(4) },
  ({
    file,
    options: { functions, spacing },
    project: { root },
    report,
  }): Visitor => {
    const images = new Set<string>();
    const svgs = new Set<string>();
    let optimized: boolean | undefined;
    return {
      ImportDeclaration(node: Node) {
        const source = sourceOf(node) ?? "";
        if (source === "next/image" || SVG.test(source)) {
          for (const local of localsOf(node, isDefault)) {
            (source === "next/image" ? images : svgs).add(local);
          }
        }
      },
      JSXOpeningElement(node: Node) {
        const element = elementOf(node);
        const name = nameOf(element);
        if (
          !name ||
          !images.has(name) ||
          !element ||
          isShadowed(element) ||
          hasSpread(node) ||
          attributeOf(node, "sizes") ||
          attributeOf(node, "unoptimized") ||
          attributeOf(node, "loader") ||
          servedAsIs(attributeOf(node, "src"), svgs)
        ) {
          return;
        }
        optimized ??= optimizes(root, file);
        const fill = attributeOf(node, "fill");
        const filled = expressionOf(fill);
        if (!optimized || (fill && filled && filled.value !== true)) {
          return;
        }
        if (fill) {
          const box = boxWidth(node, functions, spacing);
          report({
            message: `<${name} fill> has no sizes, so the browser assumes the image is as wide as the viewport and downloads a file that wide. ${box > 0 ? `Add sizes="${Math.ceil(box)}px", the width of the box it fills.` : 'Add sizes with the width it renders at, such as sizes="(min-width: 768px) 50vw, 100vw".'}`,
            node,
          });
          return;
        }
        if (styleSets(node, RESIZED)) {
          return;
        }
        const width = numberOf(node, "width");
        const height = numberOf(node, "height");
        const shapes = (certainClasses(node, functions) ?? []).filter(
          (token) =>
            SHAPE.test(utilityOf(token)) && utilityOf(token) !== "h-auto",
        );
        const sides: Record<string, string> = {};
        for (const token of shapes) {
          const [, side = "", value = ""] = SIDE.exec(utilityOf(token)) ?? [];
          if (!side || variantsOf(token).length > 0 || side in sides) {
            return;
          }
          sides[side] = value;
        }
        const { size, w = size, h = size } = sides;
        if (
          w === undefined ||
          (size !== undefined && Object.keys(sides).length > 1)
        ) {
          return;
        }
        const cropped =
          h === undefined
            ? Number.NaN
            : (sizePixels(h, spacing) * width) / height;
        const across = w === "auto" ? cropped : sizePixels(w, spacing);
        const rendered =
          h === undefined || w === "auto" ? across : Math.max(across, cropped);
        if (!(rendered > 0) || !(width > rendered * 2)) {
          return;
        }
        const fit = Math.ceil(rendered);
        report({
          message: `width={${width}} is on an image that ${shapes.join(" ")} renders ${rendered > across ? "at most " : ""}${fit}px wide, so Next serves a file up to ${width * 2}px wide for it. Set width to ${fit} and height to ${Number.isFinite(height) ? Math.round((fit * height) / width) : "match"}.`,
          node,
        });
      },
    };
  },
);
