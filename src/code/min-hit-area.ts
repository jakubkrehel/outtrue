import { join } from "node:path";

import { type Node, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import { certainClasses, tagOf } from "../lib/elements.ts";
import { list, number } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindVersion } from "../lib/tailwind.ts";
import { sizePixels } from "../lib/values.ts";

const SIZE = /^(size|w|h)-(.+)$/;

const ANY_SIZE = /^(?:size|w|h|min-w|min-h)-/;

const GROWS = /^(?:p[xytrblse]?-|inset-)/;

const EXTENDED = /^(?:after|before)$|:(?:after|before)\b/;

const POSITIONED = new Set(["absolute", "fixed", "relative", "sticky"]);

const OUTSET = /^!?(?:-inset-|inset-(?:[xy]-)?\[-)/;

function isHitSpan(classes: string[] | null) {
  const base = (classes ?? []).filter(
    (token) => variantsOf(token).length === 0,
  );
  const utilities = new Set(base.map(utilityOf));
  return (
    utilities.has("absolute") &&
    !utilities.has("pointer-events-none") &&
    base.some((token) => OUTSET.test(token))
  );
}

function extension(reach: number, version: [number, number] | undefined) {
  const [major, minor] = version ?? [4, 0];
  if (major >= 4) {
    return `after:size-${reach} after:-translate-1/2`;
  }
  const size =
    major === 3 && minor >= 4
      ? `after:size-${reach}`
      : `after:h-${reach} after:w-${reach}`;
  return `${size} after:-translate-x-1/2 after:-translate-y-1/2`;
}

export const minHitArea = ratcheted(
  { functions: list(CLASS_FUNCTIONS), size: number(24), spacing: number(4) },
  ({
    file,
    options: { functions, size, spacing },
    project: { root },
    report,
  }): Visitor => ({
    JSXOpeningElement(node: Node) {
      const tag = tagOf(node);
      const classes = certainClasses(node, functions);
      if (spacing <= 0 || (tag !== "button" && tag !== "a") || !classes) {
        return;
      }
      const sides: Record<string, number> = {};
      let written = "";
      for (const token of classes) {
        const utility = utilityOf(token);
        const [, name = "", value = ""] = SIZE.exec(utility) ?? [];
        const length = sizePixels(value, spacing);
        const side = Number.isFinite(length) ? name : "";
        if (
          variantsOf(token).some((variant) => EXTENDED.test(variant)) ||
          GROWS.test(utility) ||
          (ANY_SIZE.test(utility) &&
            (!side || variantsOf(token).length > 0 || side in sides))
        ) {
          return;
        }
        if (side) {
          sides[side] = length;
          written = written ? `${written} ${token}` : token;
        }
      }
      if ("size" in sides && ("w" in sides || "h" in sides)) return;
      const width = sides["size"] ?? sides["w"];
      const height = sides["size"] ?? sides["h"];
      if (width === undefined || height === undefined) {
        return;
      }
      const smallest = Math.min(width, height);
      if (
        smallest >= size ||
        smallest === 0 ||
        (node.parent?.children ?? []).some(
          (child) =>
            child.openingElement !== undefined &&
            isHitSpan(certainClasses(child.openingElement, functions)),
        )
      ) {
        return;
      }
      const positioned = classes.some(
        (token) =>
          variantsOf(token).length === 0 && POSITIONED.has(utilityOf(token)),
      );
      const reach = Math.ceil(Math.max(44, size) / spacing);
      const grown = extension(reach, tailwindVersion(join(root, file)));
      report({
        message: `${written} makes this <${tag}> ${smallest}px, under the ${size}px a target needs. Keep it that size and extend the hit area: ${positioned ? "" : "relative "}after:absolute after:top-1/2 after:left-1/2 ${grown}. Shrink the ::after where it would overlap another target.`,
        node,
      });
    },
  }),
);
