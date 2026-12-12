import { themeOf } from "./css.ts";
import { type Project } from "./paths.ts";
import { themed } from "./theme.ts";

export const SIZES: Record<string, string> = {
  "2xl": "1.5rem",
  "3xl": "1.875rem",
  "4xl": "2.25rem",
  "5xl": "3rem",
  "6xl": "3.75rem",
  "7xl": "4.5rem",
  "8xl": "6rem",
  "9xl": "8rem",
  base: "1rem",
  lg: "1.125rem",
  sm: "0.875rem",
  xl: "1.25rem",
  xs: "0.75rem",
};

export function pixels(value: string | null, rem: number | null) {
  const [, amount = "", unit] = /^(\d*\.?\d+)(px|rem)$/.exec(value ?? "") ?? [];
  if (unit === "px") {
    return Number(amount);
  }
  return unit === "rem" && rem !== null ? Number(amount) * rem : null;
}

export function remOf(sizes: readonly (string | null)[]) {
  const [only, ...rest] = [...new Set(sizes)];
  if (only === undefined) {
    return 16;
  }
  const [, amount = "", unit] =
    /^(\d*\.?\d+)(px|%|r?em)$/.exec(only ?? "") ?? [];
  if (rest.length > 0 || !unit) {
    return null;
  }
  return Number(amount) * (unit === "px" ? 1 : unit === "%" ? 0.16 : 16);
}

const SIZE = /^text-(?:\[(?:length:)?([^\]]+)\]|([\w.-]+))(?:\/.+)?$/;

const scaleOf = themed((sheets) => {
  const { declared, rootFontSizes } = themeOf(sheets);
  const rem = remOf(rootFontSizes);
  const reset = ["--*", "--text-*"].some((key) =>
    declared
      .get(key)
      ?.some(({ theme, value }) => theme !== null && value === "initial"),
  );
  const sizes = new Map<string, number>();
  if (!reset) {
    for (const [name, value] of Object.entries(SIZES)) {
      sizes.set(name, pixels(value, rem) ?? Number.NaN);
    }
  }
  for (const [key, entries] of declared) {
    const name = /^--text-([\w-]+)$/.exec(key)?.[1];
    if (!name || name.includes("--")) continue;
    const values = new Set(
      entries
        .filter((entry) => entry.theme !== null)
        .map((entry) => pixels(entry.value, rem)),
    );
    if (values.size) {
      const [only] = values;
      sizes.set(name, values.size === 1 && only != null ? only : Number.NaN);
    }
  }
  return { rem, sizes };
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
  { rem, sizes }: ReturnType<typeof fontSizes>,
) {
  const [, arbitrary, named = ""] = SIZE.exec(utility) ?? [];
  return arbitrary === undefined
    ? (sizes.get(named) ?? Number.NaN)
    : (pixels(arbitrary, rem) ?? Number.NaN);
}
