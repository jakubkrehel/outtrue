export const COLOR_FUNCTIONS = "rgba?|hsla?|oklch|oklab|lab|lch";

export const COLOR = new RegExp(
  String.raw`^(?:#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|(?:${COLOR_FUNCTIONS}|color)\(.+\))$`,
  "i",
);

export function pixels(value: string) {
  const [, amount = "", unit] = /^(-?\d*\.?\d+)(px|rem)$/.exec(value) ?? [];
  return unit ? Number(amount) * (unit === "rem" ? 16 : 1) : Number.NaN;
}

export function sizePixels(value: string, spacing: number) {
  const [, steps, exact] =
    /^(?:(\d+(?:\.\d+)?)|\[(\d+(?:\.\d+)?)px\])$/.exec(value) ?? [];
  return exact ? Number(exact) : Number(steps) * spacing;
}
