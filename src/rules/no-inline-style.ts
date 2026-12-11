import { join } from "node:path";

import {
  attributeName,
  elementOf,
  type Node,
  rootOf,
  valueNode,
} from "../lib/ast.ts";
import { keyOf, MOTION } from "../lib/elements.ts";
import { isFrom, STATIC_RENDERERS } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindMajor } from "../lib/tailwind.ts";
import { COLOR } from "../lib/values.ts";

const SHORTHAND =
  /^(?:animation|background|border|columnRule|container|flex|font|grid|inset|listStyle|margin|mask|offset|outline|overflow|padding|scrollMargin|scrollPadding|textDecoration|textEmphasis|transition|WebkitMask|WebkitTextStroke)/;

const SEPARATE =
  /Radius$|^(?:backgroundBlendMode|borderCollapse|borderSpacing|flexDirection|flexFlow|flexWrap|outlineOffset|overflowAnchor|overflowClipMargin|overflowWrap)$/;

const CLASSES = new Map(
  Object.entries({
    "alignItems baseline": "items-baseline",
    "alignItems center": "items-center",
    "alignItems end": "items-end",
    "alignItems flex-end": "items-end",
    "alignItems flex-start": "items-start",
    "alignItems start": "items-start",
    "alignItems stretch": "items-stretch",
    "aspectRatio 1": "aspect-square",
    "aspectRatio 1/1": "aspect-square",
    "aspectRatio 16/9": "aspect-video",
    "backgroundPosition center": "bg-center",
    "backgroundRepeat no-repeat": "bg-no-repeat",
    "backgroundSize contain": "bg-contain",
    "backgroundSize cover": "bg-cover",
    "boxSizing border-box": "box-border",
    "color currentcolor": "text-current",
    "cursor default": "cursor-default",
    "cursor grab": "cursor-grab",
    "cursor not-allowed": "cursor-not-allowed",
    "cursor pointer": "cursor-pointer",
    "display block": "block",
    "display contents": "contents",
    "display flex": "flex",
    "display grid": "grid",
    "display inline-block": "inline-block",
    "display inline-flex": "inline-flex",
    "display none": "hidden",
    "fill currentcolor": "fill-current",
    "fill none": "fill-none",
    "flex 1": "flex-1",
    "flex auto": "flex-auto",
    "flex none": "flex-none",
    "flexDirection column": "flex-col",
    "flexDirection row": "flex-row",
    "flexWrap nowrap": "flex-nowrap",
    "flexWrap wrap": "flex-wrap",
    "fontStyle italic": "italic",
    "fontWeight 400": "font-normal",
    "fontWeight 500": "font-medium",
    "fontWeight 600": "font-semibold",
    "fontWeight 700": "font-bold",
    "fontWeight bold": "font-bold",
    "fontWeight normal": "font-normal",
    "height 100%": "h-full",
    "height auto": "h-auto",
    "isolation isolate": "isolate",
    "justifyContent center": "justify-center",
    "justifyContent end": "justify-end",
    "justifyContent flex-end": "justify-end",
    "justifyContent flex-start": "justify-start",
    "justifyContent space-around": "justify-around",
    "justifyContent space-between": "justify-between",
    "justifyContent space-evenly": "justify-evenly",
    "justifyContent start": "justify-start",
    "justifyItems center": "justify-items-center",
    "objectFit contain": "object-contain",
    "objectFit cover": "object-cover",
    "overflow auto": "overflow-auto",
    "overflow hidden": "overflow-hidden",
    "overflow visible": "overflow-visible",
    "overflowX auto": "overflow-x-auto",
    "overflowX hidden": "overflow-x-hidden",
    "overflowY auto": "overflow-y-auto",
    "overflowY hidden": "overflow-y-hidden",
    "pointerEvents auto": "pointer-events-auto",
    "pointerEvents none": "pointer-events-none",
    "position absolute": "absolute",
    "position fixed": "fixed",
    "position relative": "relative",
    "position sticky": "sticky",
    "stroke currentcolor": "stroke-current",
    "stroke none": "stroke-none",
    "textAlign center": "text-center",
    "textTransform uppercase": "uppercase",
    "transform translatez(0)": "transform-gpu",
    "transformOrigin center": "origin-center",
    "transformOrigin center center": "origin-center",
    "userSelect none": "select-none",
    "verticalAlign middle": "align-middle",
    "visibility hidden": "invisible",
    "whiteSpace nowrap": "whitespace-nowrap",
    "whiteSpace pre": "whitespace-pre",
    "whiteSpace pre-line": "whitespace-pre-line",
    "whiteSpace pre-wrap": "whitespace-pre-wrap",
    "width 100%": "w-full",
    "width auto": "w-auto",
  }),
);

function camel(key: string) {
  return key.replaceAll(/-([a-z])/g, (_, letter: string) =>
    letter.toUpperCase(),
  );
}

function fixedStyleKey(property: Node) {
  const value = valueNode(property);
  const key = keyOf(property) ?? "";
  const fixed =
    value?.type === "Literal" &&
    (typeof value.value === "string" || typeof value.value === "number");
  const color =
    typeof value?.value === "string" &&
    COLOR.test(value.value) &&
    !value.value.includes("var(");
  return fixed && !color && !key.startsWith("--") ? key : "";
}

function resets(shorthand: string, longhand: string) {
  return (
    SHORTHAND.test(shorthand) &&
    longhand.startsWith(shorthand) &&
    /[A-Z]/.test(longhand.charAt(shorthand.length)) &&
    !SEPARATE.test(longhand)
  );
}

function classFor(key: string, value: unknown) {
  if (typeof value === "number") {
    const percent = Number((value * 100).toFixed(6));
    if (key === "opacity" && value >= 0 && value <= 1 && percent % 5 === 0) {
      return `opacity-${percent}`;
    }
    if (key === "zIndex" && [0, 10, 20, 30, 40, 50].includes(value)) {
      return `z-${value}`;
    }
  }
  const written = String(value)
    .toLowerCase()
    .replaceAll(/\s*\/\s*/g, "/")
    .replaceAll(/\s+/g, " ")
    .trim();
  return CLASSES.get(`${key} ${written}`);
}

export const noInlineStyle = ratcheted(
  {
    allow: list([]),
    exempt: list(STATIC_RENDERERS),
    motion: list(MOTION),
  },
  ({ file, isTest, options: { allow, exempt, motion }, project, report }) => {
    if (isTest) {
      return {};
    }
    let exempted = false;
    let tailwind: boolean | undefined;
    const reported = (property: Node) => {
      const key = fixedStyleKey(property);
      return key && !allow.includes(key) ? key : "";
    };
    return {
      ImportDeclaration(node: Node) {
        if (isFrom(String(node.source?.value), exempt)) {
          exempted = true;
        }
      },
      JSXAttribute(node: Node) {
        const owner = node.parent ? rootOf(elementOf(node.parent)) : null;
        const style = valueNode(node)?.expression;
        if (
          exempted ||
          motion.includes(owner ?? "") ||
          attributeName(node) !== "style" ||
          style?.type !== "ObjectExpression"
        ) {
          return;
        }
        const properties: Node[] = style.properties ?? [];
        // An inline shorthand resets its longhands, so a longhand moved to a class would lose to it.
        const inline = properties
          .filter((property) => keyOf(property) && !reported(property))
          .map((property) => camel(keyOf(property) ?? ""));
        for (const property of properties) {
          const key = reported(property);
          if (
            !key ||
            inline.some((shorthand) => resets(shorthand, camel(key)))
          ) {
            continue;
          }
          const value = valueNode(property)?.value;
          tailwind ??= tailwindMajor(join(project.root, file)) !== undefined;
          const name = tailwind ? classFor(camel(key), value) : undefined;
          report({
            message: name
              ? `style sets ${key} to ${String(value)}. Use the class ${name} instead, and keep style for values computed at runtime.`
              : `style sets ${key} to a fixed value. Use a class or a token, and keep style for values computed at runtime.`,
            node: property,
          });
        }
      },
    };
  },
);
