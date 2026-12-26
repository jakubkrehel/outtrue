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
