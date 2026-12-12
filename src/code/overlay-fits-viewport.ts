import { join } from "node:path";

import { type Node, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import {
  describe,
  hostTag,
  styleSets,
  writtenClasses,
} from "../lib/elements.ts";
import { isColumn, unvaried } from "../lib/flex.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindVersion } from "../lib/tailwind.ts";

const CAPPED =
  /^(?:max-h-(?!none$).+|h-(?!auto$|fit$|min$|max$).+|size-(?!auto$|fit$|min$|max$).+)$/;

const SCROLLS = /^overflow-(?:y-)?(?:auto|scroll)$/;

const CENTER_TOP = /^top-(?:1\/2|\[50%\])$/;

const CENTER_SHIFT =
  /^(?:-translate-(?:y-)?(?:1\/2|\[50%\])|translate-(?:y-)?\[-50%\])$/;

const STRETCHED = /^(?:bottom-.+|inset-(?!x-).+)$/;

const FILLS = /^inset-(?:y-)?0$/;

const CONTENT_CENTERS = /^(?:place-content-center|content-center)$/;

const ITEM_CENTERS = /^(?:place-items-center|items-center)$/;

const PHRASING = new Set([
  "a",
  "abbr",
  "audio",
  "b",
  "button",
  "canvas",
  "code",
  "em",
  "i",
  "iframe",
  "img",
  "input",
  "kbd",
  "label",
  "mark",
  "meter",
  "output",
  "picture",
  "progress",
  "select",
  "small",
  "span",
  "strong",
  "sub",
  "sup",
  "svg",
  "textarea",
  "time",
  "video",
]);

const STYLES = new Set([
  "alignItems",
  "blockSize",
  "bottom",
  "display",
  "flexDirection",
  "height",
  "inset",
  "insetBlock",
  "justifyContent",
  "maxBlockSize",
  "maxHeight",
  "overflow",
  "overflowY",
  "placeContent",
  "placeItems",
  "top",
  "transform",
  "translate",
]);

const SAFE: Record<string, string> = {
  "content-center": "align-content",
  "items-center": "align-items",
  "justify-center": "justify-content",
  "place-content-center": "place-content",
};

function bare(token: string) {
  return token.replace(/^!|!$/g, "");
}

function hasSafe(version: [number, number] | undefined) {
  const [major = 0, minor = 0] = version ?? [];
  return major > 4 || (major === 4 && minor >= 1);
}

export const overlayFitsViewport = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ file, options: { functions }, project: { root }, report }): Visitor => {
    let safe: boolean | undefined;

    const grows = (child: Node): boolean => {
      switch (child.type) {
        case "JSXElement": {
          const opening = child.openingElement;
          if (!opening) {
            return false;
          }
          const classes = writtenClasses(opening, functions);
          if (
            !classes ||
            classes.some((token) => CAPPED.test(utilityOf(token))) ||
            unvaried(classes).some(
              (utility) => utility === "absolute" || utility === "fixed",
            )
          ) {
            return false;
          }
          return (child.children ?? []).some(
            (inner) =>
              inner.type === "JSXElement" ||
              inner.type === "JSXFragment" ||
              (inner.type === "JSXExpressionContainer" && grows(inner)),
          );
        }
        case "JSXFragment": {
          return (child.children ?? []).some(grows);
        }
        case "JSXExpressionContainer": {
          return child.expression ? grows(child.expression) : false;
        }
        case "ConditionalExpression": {
          return [child.consequent, child.alternate].some(
            (branch) => branch !== undefined && grows(branch),
          );
        }
        case "LogicalExpression": {
          return child.right ? grows(child.right) : false;
        }
        case "JSXEmptyExpression":
        case "JSXText":
        case "Literal": {
          return false;
        }
        case "TemplateLiteral": {
          return (child.expressions ?? []).length > 0;
        }
        default: {
          return true;
        }
      }
    };

    const panel = (node: Node, written: string[], scroll: string) => {
      const base = written.map(bare);
      const top = base.find((token) => CENTER_TOP.test(token));
      const shift = base.find((token) => CENTER_SHIFT.test(token));
      if (
        !top ||
        !shift ||
        PHRASING.has(hostTag(node) ?? "") ||
        !(node.parent?.children ?? []).some(grows) ||
        base.some(
          (token) =>
            STRETCHED.test(utilityOf(token)) ||
            utilityOf(token) === "pointer-events-none",
        )
      ) {
        return;
      }
      report({
        message: `fixed ${top} ${shift} centers this ${describe(node)} with no height cap, so once it is taller than the viewport its top and bottom are cut off and can't be scrolled to. Add max-h-[calc(100dvh-2rem)] ${scroll}.`,
        node,
      });
    };

    const wrapper = (
      node: Node,
      written: string[],
      classes: string[],
      scroll: string,
    ) => {
      const base = written.map(utilityOf);
      const fill =
        base.find((utility) => FILLS.test(utility)) ??
        (base.includes("top-0") && base.includes("bottom-0")
          ? "top-0 bottom-0"
          : undefined);
      const flex = base.includes("flex") || base.includes("inline-flex");
      const grid = base.includes("grid") || base.includes("inline-grid");
      let center: string | undefined;
      if (flex && isColumn(classes)) {
        center = base.find((utility) => utility === "justify-center");
      } else if (flex) {
        center = base.find((utility) => utility === "items-center");
      } else if (grid) {
        center =
          base.find((utility) => CONTENT_CENTERS.test(utility)) ??
          base.find((utility) => ITEM_CENTERS.test(utility));
      }
      const children = node.parent?.children ?? [];
      if (
        !fill ||
        !center ||
        base.includes("pointer-events-none") ||
        !children.some(grows)
      ) {
        return;
      }
      if (grid && ITEM_CENTERS.test(center)) {
        report({
          message: `fixed ${fill} with ${center} can't scroll, so the bottom of a child taller than the viewport is cut off. Add ${scroll}.`,
          node,
        });
        return;
      }
      safe ??= hasSafe(tailwindVersion(join(root, file)));
      const fixed = safe
        ? `${center}-safe`
        : `[${SAFE[center] ?? ""}:safe_center]`;
      report({
        message: `fixed ${fill} with ${center} can't scroll, so a child taller than the viewport is cut off at both ends. Add ${scroll} and write ${fixed}.`,
        node,
      });
    };

    return {
      JSXOpeningElement(node: Node) {
        const classes = writtenClasses(node, functions);
        if (!classes || hostTag(node) === "dialog") {
          return;
        }
        const written = classes.filter(
          (token) => variantsOf(token).length === 0,
        );
        if (
          !unvaried(classes).includes("fixed") ||
          classes.some((token) => {
            const utility = utilityOf(token);
            return CAPPED.test(utility) || SCROLLS.test(utility);
          }) ||
          styleSets(node, STYLES)
        ) {
          return;
        }
        const scroll = classes.some((token) =>
          utilityOf(token).startsWith("overscroll-"),
        )
          ? "overflow-y-auto"
          : "overflow-y-auto overscroll-contain";
        panel(node, written, scroll);
        wrapper(node, written, classes, scroll);
      },
    };
  },
);
