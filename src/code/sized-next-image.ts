import { nameOf, type Node, stringAttribute } from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  moduleConstants,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  expressionOf,
  hasSpread,
  writtenClasses,
} from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const WIDTH = /^(?:w|size)-(?:(\d+(?:\.\d+)?)|\[(\d+(?:\.\d+)?)px\])$/;

const ANY_WIDTH = /^(?:w|size|min-w|max-w)-/;

export const sizedNextImage = ratcheted<{
  functions?: string[];
  spacing?: number;
}>(
  {
    functions: { items: { type: "string" }, type: "array" },
    spacing: { type: "number" },
  },
  (_file, { functions = CLASS_FUNCTIONS, spacing = 4 }, report): Visitor => {
    const images = new Set<string>();
    let constants = new Map<string, Node>();
    return {
      ImportDeclaration(node: Node) {
        if (node.source?.value !== "next/image") {
          return;
        }
        for (const specifier of node.specifiers ?? []) {
          const local = nameOf(specifier.local);
          if (local && specifier.type === "ImportDefaultSpecifier") {
            images.add(local);
          }
        }
      },
      JSXOpeningElement(node: Node) {
        const name = nameOf(
          typeof node.name === "object" ? node.name : undefined,
        );
        if (
          !name ||
          !images.has(name) ||
          hasSpread(node) ||
          attributeOf(node, "sizes") ||
          attributeOf(node, "unoptimized") ||
          attributeOf(node, "loader") ||
          stringAttribute(node, "src")?.endsWith(".svg")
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
        const widths = (
          writtenClasses(node, constants, functions, true) ?? []
        ).filter((token) => ANY_WIDTH.test(utilityOf(token)));
        const [token, ...others] = widths;
        const [, steps, exact] = WIDTH.exec(utilityOf(token ?? "")) ?? [];
        const rendered = exact ? Number(exact) : Number(steps) * spacing;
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
      Program(program: Node) {
        constants = moduleConstants(program);
      },
    };
  },
);
