import { dirname, join } from "node:path";

import { tokensOf, utilityOf, variantsOf } from "../../lib/classes.ts";
import { type Placed, splitTop, themeOf } from "../../lib/css.ts";
import { readFresh } from "../../lib/files.ts";
import { remOf, SIZES } from "../../lib/font-size.ts";
import { parseColor, tailwindPalette } from "../../lib/palette.ts";
import { themed } from "../../lib/theme.ts";

export type Appearance = "dark" | "light";

export type Side = "bg" | "text";

type Role =
  | { alpha: number; kind: "alpha" }
  | {
      alpha: number;
      kind: "color";
      name: string | null;
      side: Side;
      value: string;
    }
  | { kind: "quiet" }
  | { kind: "size"; value: string | null }
  | { kind: "weight"; value: string | null };

export interface Model {
  classes: ReadonlyMap<string, ReadonlyMap<string, string>>;
  dark: boolean;
  fixedScheme: Appearance | null;
  declared: ReadonlyMap<string, Placed[]>;
  names: Record<Side, string[]>;
  namespaced: Record<Side, string[]>;
  own: ReadonlySet<string>;
  palette: ReadonlyMap<string, string>;
  rem: number | null;
  roles: Map<string, Role[]>;
  scoped: ReadonlySet<string>;
  semantic: string[];
  sizes: ReadonlyMap<string, string | null>;
  version: 3 | 4;
  weights: ReadonlyMap<string, string>;
}

const WEIGHTS: Record<string, string> = {
  black: "900",
  bold: "700",
  extrabold: "800",
  extralight: "200",
  light: "300",
  medium: "500",
  normal: "400",
  semibold: "600",
  thin: "100",
};

const TEXT_LAYOUT =
  /^(?:left|center|right|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip|shadow(?:-.*)?)$/;

const BG_LAYOUT =
  /^(?:fixed|local|scroll|none|auto|cover|contain|no-repeat|repeat(?:-[xy]|-round|-space)?|(?:clip|origin)-(?:border|padding|content)|(?:top|bottom|left|right|center)(?:-(?:top|bottom|left|right))?|(?:position|size|blend)-.+)$/;

const BG_IMAGE = /^(?:(?:linear|gradient|radial|conic)(?:-.*)?|clip-text)$/;

const UNSET = new Set([
  "current",
  "inherit",
  "initial",
  "transparent",
  "unset",
]);

const FILTER =
  /^(?:brightness|contrast|grayscale|hue-rotate|invert|saturate|sepia)(?:-(.+))?$/;

const IDENTITY_FILTERS = new Set([
  "brightness-100",
  "contrast-100",
  "grayscale-0",
  "hue-rotate-0",
  "invert-0",
  "saturate-100",
  "sepia-0",
]);

const PAINTING =
  /^(?:color|background(?:-color|-image|-clip)?|opacity|filter|mix-blend-mode|-webkit-text-fill-color)$/;

const LENGTH =
  /^(?:-?\d*\.?\d+(?:px|r?em|%|vw|vh|ch|ex|pt)|(?:calc|min|max|clamp)\(.*\))$/;

const RESPONSIVE = /^(?:sm|md|lg|xl|2xl|(?:max|min)-.+|@.+)$/;

function amountOf(written: string) {
  const inner = /^\[(.+)\]$/.exec(written)?.[1] ?? written;
  const [, number = "", percent] = /^(\d*\.?\d+)(%)?$/.exec(inner) ?? [];
  if (number === "") {
    return null;
  }
  const value = Number(number);
  return percent || !written.startsWith("[") ? value / 100 : value;
}

function isReset(declared: ReadonlyMap<string, Placed[]>, key: string) {
  return [key, "--*"].some((each) =>
    declared
      .get(each)
      ?.some(({ theme, value }) => theme !== null && value === "initial"),
  );
}

function themeNames(declared: ReadonlyMap<string, Placed[]>, prefix: string) {
  return [...declared]
    .filter(
      ([key, placed]) =>
        key.startsWith(prefix) &&
        !key.includes("*") &&
        placed.some(
          ({ theme, value }) => theme !== null && value !== "initial",
        ),
    )
    .map(([key]) => key.slice(prefix.length));
}

function paletteOf(
  declared: ReadonlyMap<string, Placed[]>,
  version: readonly [number, number],
) {
  const palette = new Map(tailwindPalette(version) ?? []);
  for (const name of palette.keys()) {
    const hue = name.replace(/-\d+$/, "");
    if (
      isReset(declared, "--color-*") ||
      isReset(declared, `--color-${hue}-*`) ||
      declared
        .get(`--color-${name}`)
        ?.some(({ theme, value }) => theme !== null && value === "initial")
    ) {
      palette.delete(name);
    }
  }
  return palette;
}

function modelOf(
  sheets: string[],
  code: number,
  unresolved: string[],
): Model | null {
  if (unresolved.length > 0) return null;
  const theme = themeOf(sheets);
  const major =
    code === 0
      ? theme.tailwind
        ? 4
        : theme.config
          ? 3
          : 0
      : Math.floor(code / 1000);
  const minor = code === 0 ? 99 : code % 1000;
  if (
    !(major === 3 || major === 4) ||
    theme.uncertain ||
    (major === 4 && (theme.sheets === 0 || theme.config))
  ) {
    return null;
  }
  const declared = major === 4 ? theme.declared : new Map<string, Placed[]>();
  const palette = paletteOf(declared, [major, minor]);
  const colors = themeNames(declared, "--color-");
  const namespaced = {
    bg: themeNames(declared, "--background-color-"),
    text: themeNames(declared, "--text-color-"),
  };
  const sizes = new Map<string, string | null>(
    isReset(declared, "--text-*") ? [] : Object.entries(SIZES),
  );
  for (const name of themeNames(declared, "--text-")) {
    if (!/^(?:color|shadow)-|--/.test(name)) {
      const value =
        declared
          .get(`--text-${name}`)
          ?.findLast(({ theme: held }) => held !== null)?.value ?? null;
      sizes.set(name, value);
    }
  }
  const weights = new Map(Object.entries(WEIGHTS));
  for (const name of themeNames(declared, "--font-weight-")) {
    const value = declared.get(`--font-weight-${name}`)?.at(-1)?.value;
    if (value !== undefined) {
      weights.set(name, value);
    }
  }
  const schemes = theme.rootColorSchemes;
  const fixedScheme =
    schemes.length &&
    schemes.every((v) => /^(?:only\s+)?dark(?:\s+only)?$/.test(v))
      ? "dark"
      : schemes.every((v) =>
            /^(?:normal|(?:only\s+)?light(?:\s+only)?)$/.test(v),
          )
        ? "light"
        : null;
  return {
    classes: theme.classes,
    dark: [...declared.values()].some((placed) =>
      placed.some(
        ({ dark, value }) =>
          dark || (fixedScheme === null && value.includes("light-dark(")),
      ),
    ),
    declared,
    fixedScheme,
    names: {
      bg: [...new Set([...namespaced.bg, ...colors, ...palette.keys()])],
      text: [...new Set([...namespaced.text, ...colors, ...palette.keys()])],
    },
    namespaced,
    own: new Set(colors),
    palette,
    rem: remOf(theme.rootFontSizes),
    roles: new Map(),
    scoped: theme.scoped,
    semantic: colors.filter((name) => !/-\d+$/.test(name)),
    sizes,
    version: major,
    weights,
  };
}

export const modelFor = themed(modelOf);

const CONFIG_NAMES = ["js", "cjs", "mjs", "ts", "cts", "mts"].map(
  (extension) => `tailwind.config.${extension}`,
);

function configNear(file: string) {
  for (let folder = dirname(file); ; folder = dirname(folder)) {
    for (const name of CONFIG_NAMES) {
      const text = readFresh(join(folder, name));
      if (text !== null) {
        return text;
      }
    }
    if (dirname(folder) === folder) {
      return null;
    }
  }
}

function overridesOutsideExtend(config: string, key: string) {
  const owners: string[] = [];
  let last = "";
  for (const [token] of config.matchAll(/[\w$]+(?=["']?\s*:)|[{}]/g)) {
    if (token === "{") {
      owners.push(last);
    } else if (token === "}") {
      owners.pop();
    } else {
      last = token;
      if (token === key && !owners.includes("extend")) {
        return true;
      }
    }
  }
  return false;
}

const trusted = new WeakMap<Model, Map<string, Model>>();

export function trustedModel(model: Model, file: string) {
  if (model.version === 4) {
    return model;
  }
  const config = configNear(file);
  if (
    config === null ||
    /\bpresets\s*:/.test(config) ||
    overridesOutsideExtend(config, "colors")
  ) {
    return null;
  }
  const narrowings = trusted.get(model) ?? new Map<string, Model>();
  trusted.set(model, narrowings);
  const known = narrowings.get(config);
  if (known !== undefined) {
    return known;
  }
  const palette = new Map(
    [...model.palette].filter(([name]) => {
      const hue = name.replace(/-\d+$/, "");
      return !new RegExp(`["']?\\b${hue}\\b["']?\\s*:`).test(config);
    }),
  );
  const sizes = overridesOutsideExtend(config, "fontSize")
    ? new Map([...model.sizes.keys()].map((name) => [name, null]))
    : model.sizes;
  const narrowed: Model = {
    ...model,
    names: { bg: [...palette.keys()], text: [...palette.keys()] },
    palette,
    roles: new Map(),
    sizes,
  };
  narrowings.set(config, narrowed);
  return narrowed;
}

function namedValue(model: Model, side: Side, name: string) {
  if (model.version === 3) {
    return model.palette.get(name) ?? null;
  }
  for (const key of [
    `--${side === "bg" ? "background" : "text"}-color-${name}`,
    `--color-${name}`,
  ]) {
    const placed = model.declared
      .get(key)
      ?.findLast(({ theme }) => theme !== null);
    if (placed) {
      return placed.value === "initial"
        ? null
        : placed.theme === "inline"
          ? placed.value
          : `var(${key})`;
    }
  }
  return model.palette.has(name) ? `var(--color-${name})` : null;
}

function paintRoles(model: Model, side: Side, rest: string): Role[] {
  const quiet: Role[] = [{ kind: "quiet" }];
  if (side === "text" && TEXT_LAYOUT.test(rest)) {
    return [];
  }
  if (side === "bg" && BG_LAYOUT.test(rest)) {
    return [];
  }
  if (side === "bg" && BG_IMAGE.test(rest)) {
    return quiet;
  }
  if (UNSET.has(rest)) {
    return quiet;
  }
  const [, opacity] = /^opacity-(.+)$/.exec(rest) ?? [];
  if (opacity !== undefined) {
    const alpha = amountOf(opacity);
    if (alpha === null || (side === "bg" && alpha < 1)) {
      return quiet;
    }
    return side === "text" ? [{ alpha, kind: "alpha" }] : [];
  }
  const slash = rest.search(/\/(?![^[(]*[\])])/);
  const name = slash === -1 ? rest : rest.slice(0, slash);
  const modifier = slash === -1 ? null : rest.slice(slash + 1);
  const alpha = modifier === null ? 1 : amountOf(modifier);
  const color = (value: string, named: string | null): Role[] =>
    alpha === null
      ? quiet
      : [{ alpha, kind: "color", name: named, side, value }];
  const [, bracketed, parenthesized] =
    /^(?:\[(.+)\]|\((.+)\))$/.exec(name) ?? [];
  const arbitrary = bracketed ?? parenthesized;
  if (arbitrary !== undefined) {
    const [, hint, body = arbitrary] = /^([a-z-]+):(.+)$/.exec(arbitrary) ?? [];
    const spaced = body.replaceAll("_", " ");
    const value = spaced.startsWith("--") ? `var(${spaced})` : spaced;
    if (hint === "color") {
      return color(value, null);
    }
    if (
      side === "text" &&
      (hint === "length" || hint === "size" || (!hint && LENGTH.test(value)))
    ) {
      return [{ kind: "size", value }];
    }
    if (hint || (side === "bg" && /^(?:url|[\w-]*gradient)\(/.test(value))) {
      return side === "bg" &&
        /^(?:length|position|size|percentage)$/.test(hint ?? "")
        ? []
        : quiet;
    }
    return parseColor(value) || (side === "bg" && value.startsWith("var("))
      ? color(value, null)
      : quiet;
  }
  if (side === "text" && model.sizes.has(name)) {
    return [{ kind: "size", value: model.sizes.get(name) ?? null }];
  }
  const value = namedValue(model, side, name);
  return value === null ? quiet : color(value, name);
}

function sheetRoles(model: Model, utility: string): Role[] | null {
  const set =
    model.classes.get(utility) ??
    [...model.classes].find(
      ([name]) => name.endsWith("-*") && utility.startsWith(name.slice(0, -1)),
    )?.[1];
  if (!set) {
    return null;
  }
  const applied = tokensOf(set.get("@apply") ?? "").flatMap((token) =>
    variantsOf(token).length === 0 ? rolesOf(model, utilityOf(token)) : [],
  );
  if (
    [...set.keys()].some((property) => PAINTING.test(property)) ||
    applied.some(({ kind }) => kind === "color" || kind === "quiet")
  ) {
    return [{ kind: "quiet" }];
  }
  const size = set.get("font-size");
  const weight = set.get("font-weight");
  return [
    ...applied,
    ...(size === undefined ? [] : [{ kind: "size", value: size } as const]),
    ...(weight === undefined
      ? []
      : [{ kind: "weight", value: weight } as const]),
  ];
}

export function rolesOf(model: Model, utility: string): Role[] {
  const known = model.roles.get(utility);
  if (known) {
    return known;
  }
  // A cycle in @apply makes the paint unknown until the stylesheet is fixed.
  model.roles.set(utility, [{ kind: "quiet" }]);
  const roles = readRoles(model, utility);
  model.roles.set(utility, roles);
  return roles;
}

function readRoles(model: Model, utility: string): Role[] {
  const fromSheet = sheetRoles(model, utility);
  if (fromSheet) {
    return fromSheet;
  }
  const [, side, rest = ""] = /^(bg|text)-(.+)$/.exec(utility) ?? [];
  if (side === "bg" || side === "text") {
    return paintRoles(model, side, rest);
  }
  const [, opacity] = /^opacity-(.+)$/.exec(utility) ?? [];
  if (opacity !== undefined) {
    const alpha = amountOf(opacity);
    return alpha === null || alpha < 1 ? [{ kind: "quiet" }] : [];
  }
  if (
    utility === "sr-only" ||
    utility === "invisible" ||
    /^mix-blend-(?!normal$)/.test(utility) ||
    (FILTER.test(utility) && !IDENTITY_FILTERS.has(utility))
  ) {
    return [{ kind: "quiet" }];
  }
  const [, weight] = /^font-(.+)$/.exec(utility) ?? [];
  if (weight !== undefined) {
    const value = model.weights.get(weight) ?? /^\[(\d+)\]$/.exec(weight)?.[1];
    return value === undefined ? [] : [{ kind: "weight", value }];
  }
  const [, property = "", value = ""] =
    /^\[([\w-]+):(.+)\]$/.exec(utility) ?? [];
  if (PAINTING.test(property)) {
    return [{ kind: "quiet" }];
  }
  if (property === "font-size") {
    return [{ kind: "size", value: value.replaceAll("_", " ") }];
  }
  return property === "font-weight" ? [{ kind: "weight", value }] : [];
}

function closing(text: string, open: number) {
  let depth = 0;
  for (let index = open; index < text.length; index++) {
    if (text[index] === "(") {
      depth++;
    } else if (text[index] === ")" && --depth === 0) {
      return index;
    }
  }
  return -1;
}

function chosenFor(value: string, appearance: Appearance): string {
  const start = value.indexOf("light-dark(");
  const end = start === -1 ? -1 : closing(value, start + 10);
  if (end === -1) {
    return value;
  }
  const [light = "", dark = ""] = splitTop(value.slice(start + 11, end));
  return chosenFor(
    `${value.slice(0, start)}${appearance === "dark" ? dark : light}${value.slice(end + 1)}`,
    appearance,
  );
}

export function runtimeValues(
  model: Model,
  name: string,
  appearance: Appearance,
  styled: ReadonlySet<string>,
) {
  if (model.scoped.has(name) || styled.has(name)) {
    return null;
  }
  const placed = model.declared.get(name) ?? [];
  const light = placed.filter(
    ({ dark, value }) => !dark && value !== "initial",
  );
  const dark = placed.filter((each) => each.dark);
  const unthemed = light.filter(({ theme }) => theme === null);
  const chosen =
    appearance === "dark" && dark.length > 0
      ? dark
      : unthemed.length > 0
        ? unthemed
        : light;
  if (chosen.length > 0) {
    return [...new Set(chosen.map(({ value }) => value))];
  }
  const fallback = name.startsWith("--color-")
    ? model.palette.get(name.slice(8))
    : undefined;
  return fallback === undefined ? [] : [fallback];
}

export function expand(
  value: string,
  look: (name: string) => string[] | null,
  appearance: Appearance,
  depth = 0,
): string[] | null {
  const chosen = chosenFor(value, appearance);
  const start = chosen.indexOf("var(");
  if (start === -1) {
    return [chosen.trim()];
  }
  const end = closing(chosen, start + 3);
  if (end === -1 || depth > 8) {
    return null;
  }
  const inside = chosen.slice(start + 4, end);
  const comma = inside.indexOf(",");
  const found = look((comma === -1 ? inside : inside.slice(0, comma)).trim());
  const fallback = comma === -1 ? null : inside.slice(comma + 1).trim();
  const options =
    found === null
      ? null
      : found.length > 0
        ? found
        : fallback === null
          ? null
          : [fallback];
  const results: string[] = [];
  for (const each of options ?? []) {
    const expanded = expand(
      `${chosen.slice(0, start)}${each}${chosen.slice(end + 1)}`,
      look,
      appearance,
      depth + 1,
    );
    if (expanded === null || results.length + expanded.length > 8) {
      return null;
    }
    results.push(...expanded);
  }
  return options === null ? null : results;
}

function isOverlay(variant: string) {
  return (
    variant === "before" ||
    variant === "after" ||
    variant === "*" ||
    variant === "**" ||
    /^\[.*&.*[\s_>~+*]/.test(variant)
  );
}

export type Interaction = "hover" | "focus" | "focus-visible" | "active";
export type ContrastState = "rest" | Interaction;

function isInteraction(part: string): part is Interaction {
  return (
    part === "hover" ||
    part === "focus" ||
    part === "focus-visible" ||
    part === "active"
  );
}

export function appliesTo(interaction: Interaction, state: ContrastState) {
  return (
    interaction === state ||
    (interaction === "focus" && state === "focus-visible")
  );
}

export function placedRoles(model: Model, written: string) {
  const variants = variantsOf(written);
  const utility = utilityOf(written);
  const roles = rolesOf(model, utility);
  const dark = variants.length === 1 && variants[0] === "dark";
  const paints = roles.some(isPainting);
  const state =
    (paints || utility === "hidden") &&
    variants
      .map((part) => part.replace(/^(?:group|peer)-/, "").split("/")[0] ?? "")
      .find(isInteraction);
  const important = paints && /(?:^|:)!|!$/.test(written);
  const interaction = state
    ? {
        state,
        dark: variants.includes("dark"),
        roles,
        uncertain:
          important ||
          utility === "hidden" ||
          roles.some((role) => role.kind === "alpha") ||
          variants.some((part) => part !== state && part !== "dark"),
      }
    : null;
  return {
    base: variants.length === 0 ? roles : [],
    dark: dark ? roles : [],
    interaction,
    important,
    overlay:
      !interaction &&
      variants.some(isOverlay) &&
      roles.some(({ kind }) => kind === "color" || kind === "quiet"),
    responsive:
      variants.length > 0 &&
      variants.every((variant) => RESPONSIVE.test(variant))
        ? roles
        : [],
  };
}

export function isPainting({ kind }: Role) {
  return kind === "color" || kind === "quiet" || kind === "alpha";
}
