import { elementOf, nameOf, type Node, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import {
  attributeOf,
  certainClasses,
  expressionOf,
  hasSpread,
  textOf,
} from "../lib/elements.ts";
import { isDefault, localsOf, sourceOf } from "../lib/imports.ts";
import { list, number } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { sizePixels } from "../lib/values.ts";

const WIDTH = /^(?:w|size)-(.+)$/;

const ANY_WIDTH = /^(?:w|size|min-w|max-w)-/;

export const sizedNextImage = ratcheted(
  { functions: list(CLASS_FUNCTIONS), spacing: number(4) },
  ({ options: { functions, spacing }, report }): Visitor => {
    const images = new Set<string>();
    return {
      ImportDeclaration(node: Node) {
        if (sourceOf(node) === "next/image") {
          for (const local of localsOf(node, isDefault)) {
            images.add(local);
          }
        }
      },
      JSXOpeningElement(node: Node) {
        const name = nameOf(elementOf(node));
        if (
          !name ||
          !images.has(name) ||
          hasSpread(node) ||
          attributeOf(node, "sizes") ||
          attributeOf(node, "unoptimized") ||
          attributeOf(node, "loader") ||
          textOf(attributeOf(node, "src"))?.endsWith(".svg")
        ) {
          return;
        }
        const fill = attributeOf(node, "fill");
        const filled = expressionOf(fill);
        if (fill && filled && filled.value !== true) {
          return;
        }
        if (fill) {
          report({
            message: `<${name} fill> has no sizes, so the browser assumes the image is as wide as the viewport and downloads the largest file. Add sizes with the width it renders at, such as sizes="(min-width: 768px) 50vw, 100vw".`,
            node,
          });
          return;
        }
        const held = expressionOf(attributeOf(node, "width"));
        const width =
          held?.type === "Literal" ? Number(held.value) : Number.NaN;
        const widths = (certainClasses(node, functions) ?? []).filter((token) =>
          ANY_WIDTH.test(utilityOf(token)),
        );
        const [token, ...others] = widths;
        const [, written = ""] = WIDTH.exec(utilityOf(token ?? "")) ?? [];
        const rendered = sizePixels(written, spacing);
        if (
          !token ||
          others.length > 0 ||
          variantsOf(token).length > 0 ||
          !Number.isFinite(rendered) ||
          rendered <= 0 ||
          !(width > rendered * 2)
        ) {
          return;
        }
        report({
          message: `width={${width}} is on an image that ${token} renders ${rendered}px wide, so Next serves a file up to ${width * 2}px wide for it. Set width to ${rendered} and height to match.`,
          node,
        });
      },
    };
  },
);
