import { type Fixer, innerRange } from "../lib/ast.ts";
import { classSites } from "../lib/classes.ts";
import { list } from "../lib/options.ts";
import { markupRule } from "../lib/template.ts";

const TAILWIND_NAMES: Record<string, string> = {
  "background-colors": "background-color",
  bg: "background-color",
  colors: "color,background-color,border-color",
  shadow: "box-shadow",
  shadows: "box-shadow",
  text: "color",
  transforms: "transform",
};

const COMMON = [
  "transform",
  "opacity",
  "color",
  "background-color",
  "border-color",
  "outline-color",
  "box-shadow",
  "filter",
  "backdrop-filter",
  "translate",
  "scale",
  "rotate",
  "width",
  "height",
  "clip-path",
  "visibility",
  "display",
];

const PROPERTIES = new Set([
  ...COMMON,
  "all",
  "none",
  "auto",
  "contents",
  "scroll-position",
  "background",
  "background-position",
  "background-size",
  "border",
  "border-radius",
  "border-width",
  "bottom",
  "left",
  "right",
  "top",
  "inset",
  "margin",
  "padding",
  "gap",
  "fill",
  "stroke",
  "stroke-dashoffset",
  "stroke-dasharray",
  "stroke-width",
  "outline",
  "outline-offset",
  "outline-width",
  "text-decoration-color",
  "text-shadow",
  "font-size",
  "font-weight",
  "font-variation-settings",
  "letter-spacing",
  "line-height",
  "max-height",
  "max-width",
  "min-height",
  "min-width",
  "grid-template-rows",
  "grid-template-columns",
  "flex",
  "flex-basis",
  "flex-grow",
  "flex-shrink",
  "mask",
  "mask-position",
  "mask-size",
  "overlay",
  "content-visibility",
  "pointer-events",
  "z-index",
  "transform-origin",
  "perspective",
  "object-position",
  "caret-color",
  "accent-color",
  "column-gap",
  "row-gap",
  "inline-size",
  "block-size",
]);

function distance(a: string, b: string) {
  const rows: number[][] = [];
  for (let row = 0; row <= a.length; row++) {
    rows.push([row]);
  }
  for (let column = 1; column <= b.length; column++) {
    rows[0]?.push(column);
  }
  for (let row = 1; row <= a.length; row++) {
    for (let column = 1; column <= b.length; column++) {
      const cost = a[row - 1] === b[column - 1] ? 0 : 1;
      let best = Math.min(
        (rows[row - 1]?.[column] ?? 0) + 1,
        (rows[row]?.[column - 1] ?? 0) + 1,
        (rows[row - 1]?.[column - 1] ?? 0) + cost,
      );
      if (
        row > 1 &&
        column > 1 &&
        a[row - 1] === b[column - 2] &&
        a[row - 2] === b[column - 1]
      ) {
        best = Math.min(best, (rows[row - 2]?.[column - 2] ?? 0) + 1);
      }
      rows[row]?.push(best);
    }
  }
  return rows[a.length]?.[b.length] ?? 0;
}

function nearest(entry: string) {
  return entry.length < 5 || entry.startsWith("-") || PROPERTIES.has(entry)
    ? undefined
    : COMMON.find((property) => distance(entry, property) <= 2);
}

const LIST = /(?<![\w-])(?:transition|will-change)-\[/g;

const ENTRY = /^[a-z-]+$/;

const ENTITY = /&(?:#\d+|#x[\da-f]+|[a-z]+);/i;

export const validTransitionList = markupRule(
  { functions: list() },
  ({ options: { functions }, report }) =>
    classSites(functions, (strings) => {
      for (const { locked, node, text } of strings) {
        for (const match of text.matchAll(LIST)) {
          const lead = /\S*$/.exec(text.slice(0, match.index))?.[0] ?? "";
          const from = match.index - lead.length;
          const open = match.index + match[0].length;
          const close = text.indexOf("]", open);
          const next = text.indexOf("[", open);
          if (close === -1 || (next !== -1 && next < close)) {
            continue;
          }
          const written = text.slice(open, close);
          const entries = written.replaceAll(/\s+/g, "").split(",");
          if (!entries.every((entry) => ENTRY.test(entry))) {
            continue;
          }
          const tail = /^\S*/.exec(text.slice(close + 1))?.[0] ?? "";
          const token = text.slice(from, close + 1 + tail.length);
          const prefix = text.slice(from, open);
          if (/\s/.test(written)) {
            const joined = `${prefix}${entries.join(",")}]${tail}`;
            // ESLint decodes entities in a JSX string and Oxlint does not, so their offsets into it differ.
            const inner =
              locked ||
              (node.parent?.type === "JSXAttribute" &&
                ENTITY.test(node.raw ?? ""))
                ? undefined
                : innerRange(node, text);
            report({
              fix: inner
                ? (fixer: Fixer) =>
                    fixer.replaceTextRange(
                      [inner[0] + from, inner[0] + from + token.length],
                      joined,
                    )
                : undefined,
              message: `${token} has a space in its list, so Tailwind reads it as separate classes and writes no CSS. Write ${joined}.`,
              node,
            });
            continue;
          }
          for (const entry of entries) {
            const property = Object.hasOwn(TAILWIND_NAMES, entry)
              ? TAILWIND_NAMES[entry]
              : undefined;
            const near = property ? undefined : nearest(entry);
            if (property) {
              report({
                message: `${token} lists ${entry}, which is a Tailwind name and not a CSS property, so the browser ignores it. Write ${property}.`,
                node,
              });
            } else if (near) {
              report({
                message: `${token} lists ${entry}, which is not a CSS property, so the browser ignores it. Write ${near}.`,
                node,
              });
            }
          }
        }
      }
    }),
);
