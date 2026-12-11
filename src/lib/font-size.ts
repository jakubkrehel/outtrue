import { type Project } from "./paths.ts";
import { themed, uncommented } from "./theme.ts";
import { pixels } from "./values.ts";

const SCALE: Record<string, number> = {
  "2xl": 24,
  "3xl": 30,
  "4xl": 36,
  "5xl": 48,
  "6xl": 60,
  "7xl": 72,
  "8xl": 96,
  "9xl": 128,
  base: 16,
  lg: 18,
  sm: 14,
  xl: 20,
  xs: 12,
};

const THEME_BLOCK = /@theme\b[^{;]*\{/g;

const THEME_SIZE = /--text-([\w-]+)\s*:\s*([^;]+);/g;

const RESET = /--(?:text-)?\*\s*:\s*initial/;

const SIZE = /^text-(?:\[(?:length:)?([^\]]+)\]|([\w.-]+))(?:\/.+)?$/;

function themeBlocks(css: string) {
  return [...css.matchAll(THEME_BLOCK)].map(({ 0: opening, index }) => {
    const start = index + opening.length;
    let depth = 1;
    let end = start;
    for (; end < css.length && depth > 0; end++) {
      if (css[end] === "{") {
        depth++;
      } else if (css[end] === "}") {
        depth--;
      }
    }
    return css.slice(start, end);
  });
}

// A --text-* set inside a selector, as shadcn's theme classes do, sizes that selector alone, so only @theme counts.
const scaleOf = themed((sheets) => {
  const blocks = sheets.map(uncommented).flatMap(themeBlocks);
  const written = new Map<string, Set<number>>();
  for (const block of blocks) {
    for (const [, name = "", value = ""] of block.matchAll(THEME_SIZE)) {
      if (!name.includes("--")) {
        written.set(
          name,
          (written.get(name) ?? new Set()).add(pixels(value.trim())),
        );
      }
    }
  }
  const sizes = new Map(
    blocks.some((block) => RESET.test(block)) ? [] : Object.entries(SCALE),
  );
  for (const [name, values] of written) {
    const [value = Number.NaN] = values;
    sizes.set(name, values.size === 1 ? value : Number.NaN);
  }
  return sizes;
});

export function fontSizes(
  project: Project,
  theme: string[] | undefined,
  file: string,
) {
  return scaleOf(project, theme, false, file);
}

export function fontSizeOf(
  utility: string,
  sizes: ReadonlyMap<string, number>,
) {
  const [, arbitrary, named = ""] = SIZE.exec(utility) ?? [];
  return arbitrary === undefined
    ? (sizes.get(named) ?? Number.NaN)
    : pixels(arbitrary);
}
