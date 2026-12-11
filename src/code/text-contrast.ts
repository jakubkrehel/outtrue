import { dirname, join } from "node:path";

import {
  attributeName,
  cookedOf,
  elementOf,
  isClassAttribute,
  nameOf,
  type Node,
  rootOf,
  statementsOf,
  stringOf,
  unwrapped,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { bindingOf, constantOf } from "../lib/bindings.ts";
import {
  CLASS_FUNCTIONS,
  classAttribute,
  tokensOf,
  utilityOf,
  variantOf,
  variantsOf,
} from "../lib/classes.ts";
import { type Placed, splitTop, themeOf } from "../lib/css.ts";
import {
  attributeOf,
  expressionOf,
  hasSpread,
  holders,
  keyOf,
  styleSets,
  tagOf,
  writtenClasses,
} from "../lib/elements.ts";
import { readFresh } from "../lib/files.ts";
import { list, option } from "../lib/options.ts";
import {
  type Color,
  contrast,
  encoded,
  luminance,
  parseColor,
  tailwindPalette,
} from "../lib/palette.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindVersion } from "../lib/tailwind.ts";
import { themed } from "../lib/theme.ts";

type Appearance = "dark" | "light";

type Side = "bg" | "text";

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

interface Model {
  classes: ReadonlyMap<string, ReadonlyMap<string, string>>;
  dark: boolean;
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

const SIZES: Record<string, string> = {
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

const MERGING = new Set(["cn", "twMerge"]);

const DISABLED = /disabled|inactive/i;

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

const STYLE_PAINTS = new Set([
  "background",
  "backgroundClip",
  "backgroundColor",
  "backgroundImage",
  "color",
  "filter",
  "mixBlendMode",
  "opacity",
  "WebkitTextFillColor",
]);

const NO_TEXT_TAGS = new Set([
  "audio",
  "br",
  "canvas",
  "embed",
  "hr",
  "iframe",
  "img",
  "object",
  "picture",
  "source",
  "svg",
  "track",
  "video",
]);

const NO_TEXT_INPUTS = new Set([
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
]);

const HEADINGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);

function amountOf(written: string) {
  const inner = /^\[(.+)\]$/.exec(written)?.[1] ?? written;
  const [, number = "", percent] = /^(\d*\.?\d+)(%)?$/.exec(inner) ?? [];
  if (number === "") {
    return null;
  }
  const value = Number(number);
  return percent || !written.startsWith("[") ? value / 100 : value;
}

function pixels(value: string | null, rem: number | null) {
  const [, amount = "", unit] = /^(\d*\.?\d+)(px|rem)$/.exec(value ?? "") ?? [];
  if (unit === "px") {
    return Number(amount);
  }
  return unit === "rem" && rem !== null ? Number(amount) * rem : null;
}

function remOf(sizes: readonly string[]) {
  const [only, ...rest] = [...new Set(sizes)];
  if (only === undefined) {
    return 16;
  }
  const [, amount = "", unit] = /^(\d*\.?\d+)(px|%|r?em)$/.exec(only) ?? [];
  if (rest.length > 0 || !unit) {
    return null;
  }
  return Number(amount) * (unit === "px" ? 1 : unit === "%" ? 0.16 : 16);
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

function modelOf(sheets: string[], code: number): Model | null {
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
  return {
    classes: theme.classes,
    dark: [...declared.values()].some((placed) =>
      placed.some(({ dark }) => dark),
    ),
    declared,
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

const modelFor = themed((sheets, code: number) => modelOf(sheets, code));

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

function trustedModel(model: Model, file: string) {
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
      return alpha === null ? quiet : quiet;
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

function rolesOf(model: Model, utility: string): Role[] {
  const known = model.roles.get(utility);
  if (known) {
    return known;
  }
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

function runtimeValues(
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

function expand(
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

interface Written {
  node: Node;
  text: string;
}

interface Paint {
  alpha: number;
  name: string | null;
  side: Side;
  value: string;
  written: Written;
}

interface Need {
  allowed: readonly string[];
  variable: string;
}

interface Alternative {
  choices: ReadonlyMap<string, number>;
  exempt: boolean;
  needs: readonly Need[];
  outside: readonly Need[];
  tokens: Written[];
  unless: readonly (readonly Need[])[];
  values: ReadonlyMap<string, string>;
}

interface Group {
  alternatives: Alternative[];
}

type Part = Group | Written;

function isGroup(part: Part): part is Group {
  return "alternatives" in part;
}

function joined(first: Alternative, second: Alternative): Alternative {
  return {
    choices: new Map([...first.choices, ...second.choices]),
    exempt: first.exempt || second.exempt,
    needs: [...first.needs, ...second.needs],
    outside: [...first.outside, ...second.outside],
    tokens: [...first.tokens, ...second.tokens],
    unless: [...first.unless, ...second.unless],
    values: new Map([...first.values, ...second.values]),
  };
}

const NOTHING: Alternative = {
  choices: new Map(),
  exempt: false,
  needs: [],
  outside: [],
  tokens: [],
  unless: [],
  values: new Map(),
};

interface Test {
  conjuncts: string[];
  equality?: { negated: boolean; value: string; variable: string };
  negation?: string;
}

interface Facts {
  tests: Map<string, number>;
  values: Map<string, string>;
}

function literalOf(node: Node | null | undefined) {
  const inner = unwrapped(node);
  if (inner?.type === "Literal" && typeof inner.value !== "object") {
    return String(inner.value);
  }
  if (inner?.type === "Literal" && inner.value === null) {
    return "null";
  }
  return inner?.type === "Identifier" && nameOf(inner) === "undefined"
    ? "undefined"
    : null;
}

function parsedTest(reading: Reading, node: Node, key: string): Test {
  if (node.type === "LogicalExpression" && node.operator === "&&") {
    return {
      conjuncts: [node.left, node.right].flatMap((side) => {
        const each = unwrapped(side);
        if (!each) {
          return [];
        }
        const sideKey = testKey(reading, each);
        return reading.tests.get(sideKey)?.conjuncts ?? [sideKey];
      }),
    };
  }
  if (node.type === "UnaryExpression" && node.operator === "!") {
    const argument = unwrapped(node.argument);
    return argument
      ? { conjuncts: [key], negation: testKey(reading, argument) }
      : { conjuncts: [key] };
  }
  if (
    node.type === "BinaryExpression" &&
    /^[!=]==$/.test(node.operator ?? "")
  ) {
    const [variable, value] =
      literalOf(node.right) === null
        ? [unwrapped(node.right), literalOf(node.left)]
        : [unwrapped(node.left), literalOf(node.right)];
    if (variable && value !== null && literalOf(variable) === null) {
      return {
        conjuncts: [key],
        equality: {
          negated: node.operator?.startsWith("!") ?? false,
          value,
          variable: testKey(reading, variable),
        },
      };
    }
  }
  return { conjuncts: [key] };
}

function testKey(reading: Reading, node: Node) {
  const inner = unwrapped(node) ?? node;
  const key = reading.source.getText(inner).replaceAll(/\s+/g, " ").trim();
  if (!reading.tests.has(key)) {
    reading.tests.set(key, parsedTest(reading, inner, key));
  }
  return key;
}

const FALSY = new Set(["", "0", "NaN", "false", "null", "undefined"]);

function truthOf(
  reading: Reading,
  facts: Facts,
  test: string,
  depth = 0,
): boolean | undefined {
  const known = facts.tests.get(test);
  if (known !== undefined) {
    return known === 0;
  }
  const held = facts.values.get(test);
  if (held !== undefined) {
    return !FALSY.has(held);
  }
  const parsed = reading.tests.get(test);
  if (!parsed || depth > 8) {
    return undefined;
  }
  if (parsed.conjuncts.length > 1) {
    const truths = parsed.conjuncts.map((conjunct) =>
      truthOf(reading, facts, conjunct, depth + 1),
    );
    return truths.includes(false)
      ? false
      : truths.every((truth) => truth === true)
        ? true
        : undefined;
  }
  if (parsed.negation !== undefined) {
    const inner = truthOf(reading, facts, parsed.negation, depth + 1);
    return inner === undefined ? undefined : !inner;
  }
  const value = parsed.equality && facts.values.get(parsed.equality.variable);
  return parsed.equality && value !== undefined
    ? (value === parsed.equality.value) !== parsed.equality.negated
    : undefined;
}

function learnTest(
  reading: Reading,
  facts: Facts,
  test: string,
  truth: boolean,
  depth = 0,
) {
  facts.tests.set(test, truth ? 0 : 1);
  const parsed = reading.tests.get(test);
  if (!parsed || depth > 8) {
    return;
  }
  if (parsed.conjuncts.length > 1) {
    for (const conjunct of truth ? parsed.conjuncts : []) {
      learnTest(reading, facts, conjunct, true, depth + 1);
    }
    return;
  }
  if (parsed.negation !== undefined) {
    learnTest(reading, facts, parsed.negation, !truth, depth + 1);
  }
  if (parsed.equality && truth !== parsed.equality.negated) {
    facts.values.set(parsed.equality.variable, parsed.equality.value);
  }
}

function learn(reading: Reading, facts: Facts, alternative: Alternative) {
  for (const [test, index] of alternative.choices) {
    learnTest(reading, facts, test, index === 0);
  }
  for (const [variable, value] of alternative.values) {
    facts.values.set(variable, value);
  }
  for (const { allowed, variable } of alternative.needs) {
    const [only] = allowed;
    if (only !== undefined && allowed.length === 1) {
      facts.values.set(variable, only);
    }
  }
}

function holds(facts: Facts, { allowed, variable }: Need) {
  const value = facts.values.get(variable);
  return value === undefined ? undefined : allowed.includes(value);
}

function consistent(reading: Reading, facts: Facts, alternative: Alternative) {
  return (
    [...alternative.choices].every(([test, index]) => {
      const truth = truthOf(reading, facts, test);
      return truth === undefined || truth === (index === 0);
    }) &&
    [...alternative.values].every(([variable, value]) => {
      const known = facts.values.get(variable);
      const truth = facts.tests.get(variable);
      return (
        (known === undefined || known === value) &&
        (truth === undefined || truth === (FALSY.has(value) ? 1 : 0))
      );
    }) &&
    alternative.needs.every((need) => holds(facts, need) !== false) &&
    alternative.outside.every((need) => holds(facts, need) === false) &&
    !alternative.unless.some((needs) =>
      needs.every((need) => holds(facts, need) === true),
    )
  );
}

function copied({ tests, values }: Facts): Facts {
  return { tests: new Map(tests), values: new Map(values) };
}

function combine(parts: Part[]): Alternative[] {
  let combos = [NOTHING];
  for (const part of parts) {
    combos = isGroup(part)
      ? combos
          .flatMap((combo) =>
            part.alternatives.map((alternative) => joined(combo, alternative)),
          )
          .slice(0, 32)
      : combos.map((combo) => joined(combo, { ...NOTHING, tokens: [part] }));
  }
  return combos;
}

function propertyOf(object: Node | null | undefined, key: string) {
  return valueNode(
    (object?.properties ?? []).find((property) => keyOf(property) === key),
  );
}

function leavesClass(argument: Node | undefined, depth = 0): boolean {
  if (argument?.type !== "Identifier" || depth > 4) {
    return false;
  }
  const binding = bindingOf(argument);
  if (binding?.role !== "rest") {
    return false;
  }
  const holder =
    binding.kind === "param"
      ? binding.scope.params?.[binding.index ?? -1]
      : binding.declarator?.id;
  const pattern = holder?.type === "AssignmentPattern" ? holder.left : holder;
  return (
    (pattern?.properties ?? []).some((property) =>
      ["class", "className"].includes(keyOf(property) ?? ""),
    ) || leavesClass(unwrapped(binding.declarator?.init), depth + 1)
  );
}

function spreadMayReplaceClass(opening: Node) {
  const attributes = opening.attributes ?? [];
  const index = attributes.findIndex(isClassAttribute);
  return attributes
    .slice(index + 1)
    .some(
      (attribute) =>
        attribute.type === "JSXSpreadAttribute" &&
        !leavesClass(unwrapped(attribute.argument) ?? undefined),
    );
}

function isOnLiterally(attribute: Node | undefined) {
  if (!attribute) {
    return false;
  }
  const held = expressionOf(attribute);
  return held === undefined || held.value === true || held.value === "true";
}

function isDisabled(opening: Node) {
  return [opening, ...holders(opening)].some(
    (each) =>
      isOnLiterally(attributeOf(each, "disabled")) ||
      isOnLiterally(attributeOf(each, "aria-disabled")),
  );
}

interface Reading {
  functions: Set<string>;
  level: string;
  model: Model;
  openings: Node[];
  resolved: Map<string, Color[] | null>;
  source: { getText: (node?: Node) => string };
  styled: Set<string>;
  tests: Map<string, Test>;
  written: string[];
}

function colorsOf(reading: Reading, paint: Paint, appearance: Appearance) {
  const key = `${appearance}\n${paint.value}`;
  if (!reading.resolved.has(key)) {
    const values = expand(
      paint.value,
      (name) => runtimeValues(reading.model, name, appearance, reading.styled),
      appearance,
    );
    const colors = values?.map(parseColor) ?? null;
    reading.resolved.set(
      key,
      colors?.every((color): color is Color => color !== null) ? colors : null,
    );
  }
  return (
    reading.resolved.get(key)?.map(({ alpha, blue, green, red }) => ({
      alpha: alpha * paint.alpha,
      blue,
      green,
      red,
    })) ?? null
  );
}

interface Walk {
  facts: Facts;
  merged: boolean;
  reading: Reading;
  seen: Set<Node>;
  unreadable: boolean;
}

function walkOf(reading: Reading): Walk {
  return {
    facts: { tests: new Map(), values: new Map() },
    merged: false,
    reading,
    seen: new Set(),
    unreadable: false,
  };
}

function groupOf(
  options: Part[][],
  extra: (index: number) => Partial<Alternative>,
): Group {
  return {
    alternatives: options.flatMap((parts, index) =>
      combine(parts).map((alternative) =>
        joined(alternative, { ...NOTHING, ...extra(index) }),
      ),
    ),
  };
}

function testedGroup(
  walk: Walk,
  condition: Node | undefined,
  options: Part[][],
): Group {
  const test = condition && testKey(walk.reading, condition);
  return groupOf(options, (index) =>
    test === undefined
      ? {}
      : { choices: new Map([[test, index]]), exempt: DISABLED.test(test) },
  );
}

function keyedGroup(
  options: Part[][],
  {
    keys,
    labels,
    variable,
  }: { keys: string[]; labels: string[]; variable: string },
): Group {
  const { alternatives } = groupOf(options, (index) => ({
    exempt: DISABLED.test(variable) || DISABLED.test(labels[index] ?? ""),
    values: new Map([[variable, keys[index] ?? ""]]),
  }));
  return {
    alternatives: [
      ...alternatives,
      { ...NOTHING, outside: [{ allowed: keys, variable }] },
    ],
  };
}

function objectOf(walk: Walk, held: Node | null | undefined): Node | null {
  const inner = unwrapped(held);
  if (inner?.type === "ObjectExpression") {
    return inner;
  }
  if (inner?.type === "Identifier" && !walk.seen.has(inner)) {
    walk.seen.add(inner);
    return objectOf(walk, unwrapped(constantOf(inner)));
  }
  if (inner?.type === "MemberExpression" && !inner.computed) {
    return objectOf(
      walk,
      propertyOf(objectOf(walk, inner.object), nameOf(inner.property) ?? ""),
    );
  }
  return null;
}

function entriesOf(object: Node | null) {
  return (object?.properties ?? []).filter(
    (entry) => entry.type === "Property",
  );
}

const CLASS_KEYS = new Set(["class", "className"]);

function variantParts(walk: Walk, definition: Node, call: Node): Part[] {
  const [base, config] = definition.arguments ?? [];
  const passed = objectOf(walk, call.arguments?.[0]);
  const settings = objectOf(walk, config);
  const parts = partsOf(walk, base);
  const named = `cva:${call.range?.join(":") ?? ""}:`;
  const variableOf = (key: string) => {
    const given = unwrapped(propertyOf(passed, key));
    return given && literalOf(given) === null
      ? testKey(walk.reading, given)
      : `${named}${key}`;
  };
  for (const property of entriesOf(passed)) {
    const key = keyOf(property);
    const given = unwrapped(valueNode(property));
    if (key !== null && given?.type === "Literal" && !CLASS_KEYS.has(key)) {
      walk.facts.values.set(`${named}${key}`, String(given.value));
    }
  }
  for (const property of entriesOf(
    objectOf(walk, propertyOf(settings, "variants")),
  )) {
    const key = keyOf(property) ?? "";
    const entries = entriesOf(objectOf(walk, valueNode(property)));
    const given = unwrapped(propertyOf(passed, key));
    if (given?.type === "Literal") {
      const picked = entries.find(
        (entry) => keyOf(entry) === String(given.value),
      );
      parts.push(...partsOf(walk, picked && valueNode(picked)));
      continue;
    }
    parts.push(
      keyedGroup(
        entries.map((entry) => partsOf(walk, valueNode(entry))),
        {
          keys: entries.map((entry) => keyOf(entry) ?? ""),
          labels: entries.map((entry) => `${key} ${keyOf(entry) ?? ""}`),
          variable: variableOf(key),
        },
      ),
    );
  }
  for (const compound of propertyOf(settings, "compoundVariants")?.elements ??
    []) {
    const object = objectOf(walk, compound);
    const classes =
      propertyOf(object, "className") ?? propertyOf(object, "class");
    walk.unreadable ||=
      entriesOf(object).length !== (object?.properties ?? []).length;
    const needs = entriesOf(object).flatMap((entry): Need[] => {
      const key = keyOf(entry);
      if (key !== null && CLASS_KEYS.has(key)) {
        return [];
      }
      const held = unwrapped(valueNode(entry));
      const allowed = (
        held?.type === "ArrayExpression" ? (held.elements ?? []) : [held]
      ).map((each) => literalOf(each));
      walk.unreadable ||= key === null || allowed.includes(null);
      return [
        { allowed: allowed as string[], variable: variableOf(key ?? "") },
      ];
    });
    const exempt = DISABLED.test(
      compound ? walk.reading.source.getText(compound) : "",
    );
    parts.push(
      groupOf([partsOf(walk, classes), []], (index) =>
        index === 0 ? { exempt, needs } : { unless: [needs] },
      ),
    );
  }
  parts.push(
    ...partsOf(
      walk,
      propertyOf(passed, "className") ?? propertyOf(passed, "class"),
    ),
  );
  return parts;
}

function templateParts(walk: Walk, template: Node): Part[] {
  const quasis = (template.quasis ?? []).map((quasi) => cookedOf(quasi) ?? "");
  return (template.quasis ?? []).flatMap((quasi, index) => {
    const raw = quasis[index] ?? "";
    const next = quasis[index + 1];
    const words = tokensOf(raw);
    if (index > 0 && !/^\s/.test(raw)) {
      words.shift();
    }
    if (next !== undefined && !/\s$/.test(raw)) {
      words.pop();
    }
    const expression = template.expressions?.[index];
    const apart =
      (raw === "" ? index === 0 : /\s$/.test(raw)) &&
      (next === "" ? index + 2 === quasis.length : /^\s/.test(next ?? ""));
    const parts: Part[] = words.map((text) => ({ node: quasi, text }));
    if (expression && apart) {
      parts.push(...partsOf(walk, expression));
    }
    return parts;
  });
}

function memberParts(walk: Walk, member: Node): Part[] {
  const object = objectOf(walk, member.object);
  const key = member.computed
    ? member.property?.type === "Literal"
      ? String(member.property.value)
      : null
    : nameOf(member.property);
  if (key !== null) {
    return partsOf(walk, propertyOf(object, key));
  }
  const entries = entriesOf(object);
  const keys = entries.map((entry) => keyOf(entry) ?? "");
  return entries.length > 0 && member.property
    ? [
        keyedGroup(
          entries.map((entry) => partsOf(walk, valueNode(entry))),
          {
            keys,
            labels: keys,
            variable: testKey(walk.reading, member.property),
          },
        ),
      ]
    : [];
}

function objectParts(walk: Walk, object: Node): Part[] {
  return (object.properties ?? []).flatMap((property): Part[] => {
    const key = keyOf(property);
    const applied = unwrapped(valueNode(property));
    if (key === null || applied?.value === false) {
      return [];
    }
    const tokens = tokensOf(key).map((text) => ({
      node: property.key ?? property,
      text,
    }));
    return applied?.value === true
      ? tokens
      : [testedGroup(walk, applied ?? undefined, [tokens, []])];
  });
}

function callParts(walk: Walk, call: Node): Part[] {
  const name = nameOf(call.callee) ?? "";
  if (walk.reading.functions.has(name)) {
    walk.merged ||= MERGING.has(name);
    return (call.arguments ?? []).flatMap((argument) =>
      partsOf(walk, argument),
    );
  }
  const definition =
    call.callee?.type === "Identifier"
      ? unwrapped(constantOf(call.callee))
      : null;
  return definition?.type === "CallExpression" &&
    nameOf(definition.callee) === "cva"
    ? variantParts(walk, definition, call)
    : [];
}

function partsOf(walk: Walk, node: Node | null | undefined): Part[] {
  const inner = unwrapped(node);
  switch (inner?.type) {
    case "Literal": {
      return typeof inner.value === "string"
        ? tokensOf(inner.value).map((text) => ({ node: inner, text }))
        : [];
    }
    case "TemplateLiteral": {
      return templateParts(walk, inner);
    }
    case "JSXExpressionContainer": {
      return partsOf(walk, inner.expression);
    }
    case "CallExpression": {
      return callParts(walk, inner);
    }
    case "ConditionalExpression": {
      return [
        testedGroup(walk, inner.test, [
          partsOf(walk, inner.consequent),
          partsOf(walk, inner.alternate),
        ]),
      ];
    }
    case "LogicalExpression": {
      const right = partsOf(walk, inner.right);
      return [
        testedGroup(
          walk,
          inner.operator === "??" ? undefined : inner.left,
          inner.operator === "&&"
            ? [right, []]
            : [partsOf(walk, inner.left), right],
        ),
      ];
    }
    case "ArrayExpression": {
      return (inner.elements ?? []).flatMap((element) =>
        partsOf(walk, element),
      );
    }
    case "ObjectExpression": {
      return objectParts(walk, inner);
    }
    case "Identifier": {
      if (walk.seen.has(inner)) {
        return [];
      }
      walk.seen.add(inner);
      return partsOf(walk, unwrapped(constantOf(inner)));
    }
    case "MemberExpression": {
      return memberParts(walk, inner);
    }
    default: {
      return [];
    }
  }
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

function placedRoles(model: Model, written: string) {
  const variants = variantsOf(written);
  const roles = rolesOf(model, utilityOf(written));
  const dark = variants.length === 1 && variants[0] === "dark";
  return {
    base: variants.length === 0 ? roles : [],
    dark: dark ? roles : [],
    overlay:
      variants.some(isOverlay) &&
      roles.some(({ kind }) => kind === "color" || kind === "quiet"),
    responsive:
      variants.length > 0 &&
      variants.every((variant) => RESPONSIVE.test(variant))
        ? roles
        : [],
  };
}

function isPainting({ kind }: Role) {
  return kind === "color" || kind === "quiet" || kind === "alpha";
}

function isRelevant(model: Model, { tokens }: Alternative) {
  return tokens.some(({ text }) => {
    const { base, dark, overlay } = placedRoles(model, text);
    return overlay || base.some(isPainting) || dark.some(isPainting);
  });
}

interface State {
  exempt: boolean;
  facts: Facts;
  tokens: Written[];
}

function statesOf(reading: Reading, parts: Part[], seed: Facts): State[] {
  const groups = parts.filter(isGroup);
  const relevant = new Set(
    groups
      .flatMap(({ alternatives }) => alternatives)
      .filter((alternative) => isRelevant(reading.model, alternative)),
  );
  const build = (active?: Group, chosen?: Alternative): State[] => {
    const start = copied(seed);
    if (chosen && !consistent(reading, start, chosen)) {
      return [];
    }
    if (chosen) {
      learn(reading, start, chosen);
    }
    for (const forcing of [false, true]) {
      const picks = new Map<Group, Alternative>();
      let budget = 200;
      const solve = (index: number, facts: Facts): Facts | null => {
        const group = groups[index];
        if (!group) {
          return facts;
        }
        if (group === active) {
          return solve(index + 1, facts);
        }
        budget -= 1;
        if (budget < 0) {
          return null;
        }
        const open = group.alternatives.filter((alternative) =>
          consistent(reading, facts, alternative),
        );
        const quiet = open.filter((alternative) => !relevant.has(alternative));
        for (const alternative of quiet.length > 0 || !forcing
          ? quiet
          : open.length === 1
            ? open
            : []) {
          const next = copied(facts);
          learn(reading, next, alternative);
          picks.set(group, alternative);
          const solved = solve(index + 1, next);
          if (solved) {
            return solved;
          }
        }
        picks.delete(group);
        return null;
      };
      const facts = solve(0, start);
      if (facts) {
        if (active && chosen) {
          picks.set(active, chosen);
        }
        return [
          {
            exempt: [...picks.values()].some(
              (alternative) =>
                alternative.exempt &&
                (alternative === chosen || relevant.has(alternative)),
            ),
            facts,
            tokens: parts.flatMap((part) =>
              isGroup(part) ? (picks.get(part)?.tokens ?? []) : [part],
            ),
          },
        ];
      }
    }
    return [];
  };
  return [
    ...build(),
    ...groups.flatMap((group) =>
      group.alternatives
        .filter((alternative) => relevant.has(alternative))
        .flatMap((alternative) => build(group, alternative)),
    ),
  ];
}

interface Paints {
  bg: Paint[];
  quiet: boolean;
  text: Paint[];
  textAlpha: number;
}

function paintsOf(model: Model, tokens: Written[]) {
  const base: Paints = { bg: [], quiet: false, text: [], textAlpha: 1 };
  const dark: Paints = { bg: [], quiet: false, text: [], textAlpha: 1 };
  for (const written of tokens) {
    const roles = placedRoles(model, written.text);
    if (roles.overlay) {
      return null;
    }
    for (const [target, held] of [
      [base, roles.base],
      [dark, roles.dark],
    ] as const) {
      for (const role of held) {
        if (role.kind === "quiet") {
          target.quiet = true;
        } else if (role.kind === "alpha") {
          target.textAlpha = role.alpha;
        } else if (role.kind === "color") {
          target[role.side].push({
            alpha: role.alpha,
            name: role.name,
            side: role.side,
            value: role.value,
            written,
          });
        }
      }
    }
  }
  return { base, dark };
}

function single(paints: Paint[], merged: boolean) {
  if (paints.length === 0) {
    return undefined;
  }
  return merged || new Set(paints.map(({ written }) => written.text)).size === 1
    ? paints.at(-1)
    : null;
}

interface Pair {
  bg: Paint;
  text: Paint;
}

function withAlpha(paint: Paint, alpha: number): Paint {
  return alpha === 1 ? paint : { ...paint, alpha: paint.alpha * alpha };
}

function unchanged(override: Paint | null | undefined, paint?: Paint) {
  return override &&
    paint &&
    utilityOf(override.written.text) === utilityOf(paint.written.text)
    ? paint
    : override;
}

function pairsOf(
  { base, dark }: { base: Paints; dark: Paints },
  merged: boolean,
): Partial<Record<Appearance, Pair>> {
  const text = single(base.text, merged);
  const bg = single(base.bg, merged);
  if (text === null || bg === null || base.quiet) {
    return {};
  }
  const darkText = unchanged(single(dark.text, merged), text);
  const darkBg = unchanged(single(dark.bg, merged), bg);
  const shownText = darkText ?? text;
  const shownBg = darkBg ?? bg;
  return {
    ...(text && bg && { light: { bg, text: withAlpha(text, base.textAlpha) } }),
    ...(darkText !== null &&
      darkBg !== null &&
      !dark.quiet &&
      shownText &&
      shownBg && {
        dark: {
          bg: shownBg,
          text: withAlpha(
            shownText,
            dark.textAlpha === 1 ? base.textAlpha : dark.textAlpha,
          ),
        },
      }),
  };
}

interface Measured {
  appearance: Appearance;
  best: number;
  bg: Color[];
  pair: Pair;
  text: Color[];
  worst: number;
}

function measure(
  reading: Reading,
  pair: Pair,
  appearance: Appearance,
): Measured | null {
  const text = colorsOf(reading, pair.text, appearance);
  const bg = colorsOf(reading, pair.bg, appearance);
  if (!text || !bg || bg.some(({ alpha }) => alpha < 0.999)) {
    return null;
  }
  const ratios = text.flatMap((shown) =>
    bg.map((under) => contrast(shown, under)),
  );
  return {
    appearance,
    best: Math.max(...ratios.map(({ high }) => high)),
    bg,
    pair,
    text,
    worst: Math.min(...ratios.map(({ low }) => low)),
  };
}

function isCovered(reading: Reading, element: Node) {
  return (element.children ?? []).some((child) => {
    const tokens =
      child.openingElement &&
      writtenClasses(child.openingElement, reading.written);
    return (
      tokens?.some((token) => token === "absolute" || token === "fixed") &&
      tokens.includes("inset-0") &&
      tokens.some(
        (token) =>
          utilityOf(token).startsWith("bg-") &&
          placedRoles(reading.model, token).base.some(isPainting),
      )
    );
  });
}

function ownsPaint(reading: Reading, opening: Node) {
  const tokens = writtenClasses(opening, reading.written);
  return (
    tokens === null ||
    tokens.some((token) => {
      const { base, dark } = placedRoles(reading.model, token);
      return [...base, ...dark].some(isPainting);
    })
  );
}

function returned(callback: Node | undefined) {
  const body = unwrapped(callback?.body as Node | undefined);
  if (body?.type !== "BlockStatement") {
    return body;
  }
  return statementsOf(body).find(({ type }) => type === "ReturnStatement")
    ?.argument;
}

interface Rendering {
  facts: Facts;
  reading: Reading;
}

function branchOf({ facts, reading }: Rendering, test: Node | undefined) {
  const truth = test && truthOf(reading, facts, testKey(reading, test));
  return truth === undefined ? undefined : truth ? 0 : 1;
}

function expressionRenders(
  rendering: Rendering,
  expression: Node | null | undefined,
  depth: number,
): boolean {
  const inner = unwrapped(expression);
  if (!inner || depth > 6) {
    return false;
  }
  const renders = (held: Node | null | undefined, deeper = depth) =>
    expressionRenders(rendering, held, deeper);
  switch (inner.type) {
    case "JSXElement":
    case "JSXFragment": {
      return childRenders(rendering, inner, depth);
    }
    case "JSXEmptyExpression": {
      return false;
    }
    case "Literal": {
      return typeof inner.value === "string"
        ? inner.value.trim() !== ""
        : typeof inner.value === "number";
    }
    case "LogicalExpression": {
      return inner.operator === "&&"
        ? branchOf(rendering, inner.left) !== 1 && renders(inner.right)
        : renders(inner.left) || renders(inner.right);
    }
    case "ConditionalExpression": {
      const branch = branchOf(rendering, inner.test);
      return (
        (branch !== 1 && renders(inner.consequent)) ||
        (branch !== 0 && renders(inner.alternate))
      );
    }
    case "Identifier": {
      const name = nameOf(inner) ?? "";
      if (/icon/i.test(name) || name === "undefined") {
        return false;
      }
      const constant = unwrapped(constantOf(inner));
      return constant ? renders(constant, depth + 1) : true;
    }
    case "MemberExpression": {
      return !/icon/i.test(nameOf(inner.property) ?? "");
    }
    case "CallExpression": {
      return nameOf(inner.callee?.property) === "map"
        ? renders(returned(inner.arguments?.[0]), depth + 1)
        : true;
    }
    default: {
      return true;
    }
  }
}

function childRenders(
  rendering: Rendering,
  child: Node,
  depth: number,
): boolean {
  switch (child.type) {
    case "JSXText": {
      return (stringOf(child) ?? "").trim() !== "";
    }
    case "JSXExpressionContainer": {
      return expressionRenders(rendering, child.expression, depth);
    }
    case "JSXFragment": {
      return (child.children ?? []).some((each) =>
        childRenders(rendering, each, depth),
      );
    }
    case "JSXElement": {
      const opening = child.openingElement;
      return (
        opening !== undefined &&
        tagOf(opening) !== null &&
        !ownsPaint(rendering.reading, opening) &&
        rendersText(rendering, child, depth + 1)
      );
    }
    default: {
      return false;
    }
  }
}

function rendersText(rendering: Rendering, element: Node, depth = 0): boolean {
  const opening = element.openingElement;
  if (!opening || depth > 6) {
    return false;
  }
  const tag = tagOf(opening);
  if (tag !== null && NO_TEXT_TAGS.has(tag)) {
    return false;
  }
  if (tag === "input") {
    const type = expressionOf(attributeOf(opening, "type"));
    return !NO_TEXT_INPUTS.has(
      type?.type === "Literal" ? String(type.value) : "text",
    );
  }
  if (tag === "select" || tag === "textarea") {
    return true;
  }
  const children = element.children ?? [];
  return children.length === 0
    ? hasSpread(opening) && !partPaintsText(rendering.reading, opening)
    : children.some((child) => childRenders(rendering, child, depth));
}

function paintsOwnText(reading: Reading, opening: Node) {
  const roles = partsOf(walkOf(reading), valueNode(classAttribute(opening)))
    .flatMap((part) =>
      isGroup(part)
        ? part.alternatives.flatMap(({ tokens }) => tokens)
        : [part],
    )
    .flatMap(({ text }) => placedRoles(reading.model, text).base);
  const paints = (side: Side) =>
    roles.some((role) => role.kind === "color" && role.side === side);
  return paints("text") && !paints("bg");
}

function partPaintsText(reading: Reading, opening: Node) {
  const element = elementOf(opening);
  const root = rootOf(element);
  return (
    element?.type === "JSXMemberExpression" &&
    reading.openings.some(
      (other) =>
        other !== opening &&
        rootOf(elementOf(other)) === root &&
        paintsOwnText(reading, other),
    )
  );
}

function forcedOf(reading: Reading, opening: Node) {
  for (const holder of [opening, ...holders(opening)]) {
    const tokens = writtenClasses(holder, reading.written) ?? [];
    const forced = (["dark", "light"] as const).find((appearance) =>
      tokens.includes(appearance),
    );
    if (forced) {
      return forced;
    }
  }
  return null;
}

type Kind = "size" | "weight";

function valuesIn(model: Model, tokens: readonly string[], kind: Kind) {
  const base: (string | null)[] = [];
  const responsive: (string | null)[] = [];
  for (const token of tokens) {
    const placed = placedRoles(model, token);
    for (const role of placed.base) {
      if (role.kind === kind) {
        base.push(role.value);
      }
    }
    for (const role of placed.responsive) {
      if (role.kind === kind) {
        responsive.push(role.value);
      }
    }
  }
  return { base, responsive };
}

function inherited(reading: Reading, opening: Node, kind: Kind) {
  for (const holder of [opening, ...holders(opening)]) {
    const tag = tagOf(holder) ?? "";
    const tokens =
      holder === opening ? [] : (writtenClasses(holder, reading.written) ?? []);
    const { base, responsive } = valuesIn(reading.model, tokens, kind);
    if (base.length > 0) {
      return [...base, ...responsive];
    }
    if (HEADINGS.has(tag)) {
      return [null];
    }
  }
  return [kind === "size" ? "1rem" : "400"];
}

function texts(tokens: Written[]) {
  return tokens.map(({ text }) => text);
}

function possible(reading: Reading, parts: Part[], opening: Node, kind: Kind) {
  const fixed = valuesIn(
    reading.model,
    texts(parts.filter((part): part is Written => !isGroup(part))),
    kind,
  );
  const grouped = parts.filter(isGroup).flatMap(({ alternatives }) =>
    alternatives.flatMap(({ tokens }) => {
      const { base, responsive } = valuesIn(reading.model, texts(tokens), kind);
      return [...base, ...responsive];
    }),
  );
  return [
    ...(fixed.base.length > 0 ? fixed.base : inherited(reading, opening, kind)),
    ...fixed.responsive,
    ...grouped,
  ];
}

const WEIGHT_WORDS: Record<string, number> = { bold: 700, bolder: 700 };

function largeOf(reading: Reading, parts: Part[], opening: Node) {
  const sizes = possible(reading, parts, opening, "size").map((value) =>
    pixels(value, reading.model.rem),
  );
  if (sizes.some((size) => size === null)) {
    return null;
  }
  const smallest = Math.min(...(sizes as number[]));
  const lightest = Math.min(
    ...possible(reading, parts, opening, "weight").map(
      (value) => WEIGHT_WORDS[value ?? ""] ?? (Number(value) || 0),
    ),
  );
  return smallest >= 24 || (smallest >= 18.66 && lightest >= 700);
}

function ratioText(ratio: number, ceiling?: number) {
  const rounded =
    ceiling === undefined
      ? Math.floor(ratio * 100) / 100
      : Math.min(Math.round(ratio * 100) / 100, ceiling - 0.01);
  return rounded.toFixed(2);
}

function distance(first: Color, second: Color) {
  return (["red", "green", "blue"] as const).reduce(
    (sum, channel) =>
      sum + (encoded(first[channel]) - encoded(second[channel])) ** 2,
    0,
  );
}

function rampOf(name: string) {
  return /^(.+)-\d+$/.exec(name)?.[1];
}

function stepsOf(model: Model, side: Side, ramp: string) {
  const steps = model.names[side].filter((each) => rampOf(each) === ramp);
  const own = steps.filter((each) => model.own.has(each));
  return own.length > 0 ? own : steps;
}

function familyOf(model: Model, side: Side, name: string | null) {
  if (name === null) {
    return [];
  }
  const ramp = rampOf(name);
  if (ramp !== undefined) {
    return stepsOf(model, side, ramp).filter((each) => each !== name);
  }
  const namespaced = model.namespaced[side].includes(name);
  const pool = namespaced
    ? model.namespaced[side]
    : model.semantic.includes(name)
      ? model.semantic
      : [];
  const [head = "", ...rest] = name.split("-");
  if (rest.length === 0) {
    return namespaced
      ? pool.filter((each) => each !== name && !each.includes("-"))
      : [];
  }
  return pool.filter(
    (each) =>
      each !== name && (each.split("-")[0] === head || each === rest.join("-")),
  );
}

function pointerOf(model: Model, side: Side, name: string | null) {
  if (name === null || model.version === 3) {
    return null;
  }
  const key = [
    `--${side === "bg" ? "background" : "text"}-color-${name}`,
    `--color-${name}`,
  ].find((each) => model.declared.has(each));
  const [placed, ...others] = (key && model.declared.get(key)) || [];
  const [, step = ""] =
    /^var\(--color-([a-z][\w-]*-\d+)\)$/.exec(placed?.value ?? "") ?? [];
  const ramp = rampOf(step);
  return key &&
    others.length === 0 &&
    placed?.theme !== null &&
    ramp !== undefined &&
    model.names[side].includes(step)
    ? {
        key,
        step,
        steps: stepsOf(model, side, ramp).filter((each) => each !== step),
      }
    : null;
}

interface Candidate {
  paint: Paint;
  worst: number;
}

function candidateFor(
  reading: Reading,
  original: Paint,
  name: string,
  entries: Measured[],
  need: number,
  flips: boolean,
): Candidate | null {
  const utility = utilityOf(original.written.text);
  const [, modifier = ""] =
    original.side === "text" ? (/(\/[^/[\]()]+)$/.exec(utility) ?? []) : [];
  const replacement = `${original.side}-${name}${modifier}`;
  const role = rolesOf(reading.model, replacement).find(
    (each) => each.kind === "color",
  );
  if (role?.kind !== "color") {
    return null;
  }
  const paint: Paint = {
    alpha: role.alpha,
    name,
    side: original.side,
    value: role.value,
    written: {
      node: original.written.node,
      text: `${variantOf(original.written.text)}${replacement}`,
    },
  };
  let worst = Number.POSITIVE_INFINITY;
  for (const entry of entries) {
    const measured = measure(
      reading,
      { ...entry.pair, [original.side]: paint },
      entry.appearance,
    );
    if (
      !measured ||
      measured.worst < need ||
      (!flips &&
        polarityOf(entry) !== 0 &&
        polarityOf(measured) !== polarityOf(entry))
    ) {
      return null;
    }
    worst = Math.min(worst, measured.worst);
  }
  return { paint, worst };
}

function polarityOf({ bg: [bg], text: [text] }: Measured) {
  const gap = text && bg ? luminance(text) - luminance(bg) : 0;
  return Math.abs(gap) < 1e-6 ? 0 : Math.sign(gap);
}

function sameColors(first: Color[], second: Color[]) {
  return (
    first.length === second.length &&
    first.every(
      (color, index) => distance(color, second[index] ?? color) < 1e-9,
    )
  );
}

function nearest(
  reading: Reading,
  original: Paint,
  names: string[],
  entries: Measured[],
  need: number,
  switched?: Appearance,
) {
  const appearance = switched ?? entries[0]?.appearance ?? "light";
  const target = colorsOf(reading, original, appearance)?.[0];
  if (!target) {
    return null;
  }
  const ranked = names
    .map((name) => {
      const role = rolesOf(reading.model, `${original.side}-${name}`).find(
        (each) => each.kind === "color",
      );
      const color =
        role?.kind === "color"
          ? colorsOf(
              reading,
              { ...original, alpha: original.alpha, value: role.value },
              appearance,
            )?.[0]
          : undefined;
      return {
        away: color ? distance(color, target) : Number.POSITIVE_INFINITY,
        name,
      };
    })
    .filter(({ away }) => Number.isFinite(away))
    .toSorted((first, second) => first.away - second.away);
  for (const { name } of ranked) {
    const found = candidateFor(
      reading,
      original,
      name,
      entries,
      need,
      switched !== undefined,
    );
    if (found) {
      return found;
    }
  }
  return null;
}

function switching(reading: Reading, side: Side) {
  return reading.model.names[side].filter((name) => {
    const role = rolesOf(reading.model, `${side}-${name}`).find(
      (each) => each.kind === "color",
    );
    if (role?.kind !== "color") {
      return false;
    }
    const paint = {
      alpha: 1,
      name,
      side,
      value: role.value,
      written: { node: {} as Node, text: "" },
    };
    const light = colorsOf(reading, paint, "light");
    const dark = colorsOf(reading, paint, "dark");
    return light !== null && dark !== null && !sameColors(light, dark);
  });
}

function suggestionOf(
  reading: Reading,
  failing: Measured[],
  measured: Measured[],
  need: number,
) {
  const [first] = failing;
  if (!first) {
    return "";
  }
  const { pair } = first;
  const using = (side: Side) =>
    measured.filter((entry) => entry.pair[side].written === pair[side].written);
  const other = measured.find(
    (entry) =>
      entry.appearance !== first.appearance &&
      entry.pair.text.written === pair.text.written &&
      entry.pair.bg.written === pair.bg.written,
  );
  if (failing.length === 1 && other) {
    const textChanges = !sameColors(first.text, other.text);
    if (textChanges === sameColors(first.bg, other.bg)) {
      const side: Side = textChanges ? "bg" : "text";
      const found = nearest(
        reading,
        pair[side],
        switching(reading, side),
        using(side),
        need,
        other.appearance,
      );
      if (found) {
        return ` ${found.paint.written.text} changes with the theme and measures ${ratioText(found.worst)}:1.`;
      }
    }
  }
  const [text, bg] = [first.text[0], first.bg[0]];
  const lighter = text && bg ? luminance(text) > luminance(bg) : false;
  const sides: Side[] =
    lighter || pair.text.name === "white" || pair.text.name === "black"
      ? ["bg", "text"]
      : ["text", "bg"];
  const on = (side: Side) =>
    side === "text" ? ` on ${pair.bg.written.text}` : "";
  for (const side of sides) {
    const family = familyOf(reading.model, side, pair[side].name);
    const found = nearest(reading, pair[side], family, using(side), need);
    if (found) {
      return ` ${found.paint.written.text} measures ${ratioText(found.worst)}:1${on(side)}.`;
    }
    const shared =
      failing.length < using(side).length &&
      variantsOf(pair[side].written.text).length === 0;
    const scoped = shared
      ? nearest(reading, pair[side], family, failing, need)
      : null;
    if (scoped) {
      const utility = utilityOf(scoped.paint.written.text);
      const darkFailing = using(side).filter(
        (entry) => entry.appearance === "dark" && entry.best < need,
      );
      const darkFix =
        darkFailing.length > 0
          ? nearest(reading, pair[side], family, darkFailing, need)
          : null;
      const written =
        first.appearance === "light"
          ? `${utility} dark:${utilityOf((darkFix?.paint ?? pair[side]).written.text)}`
          : `dark:${utility}`;
      return ` ${written} measures ${ratioText(scoped.worst)}:1${on(side)}.`;
    }
  }
  for (const side of sides) {
    const pointer = pointerOf(reading.model, side, pair[side].name);
    const found =
      pointer && nearest(reading, pair[side], pointer.steps, using(side), need);
    if (pointer && found) {
      return ` ${pointer.key} points at --color-${pointer.step}, and --color-${found.paint.name} measures ${ratioText(found.worst)}:1${on(side)}.`;
    }
  }
  return lighter
    ? " Use a lighter text color or a darker background."
    : " Use a darker text color or a lighter background.";
}

function reportsOf(
  reading: Reading,
  measured: Measured[],
  attempted: number,
  large: boolean | null,
) {
  const aaa = reading.level === "AAA";
  const need = aaa ? (large === false ? 7 : 4.5) : large === false ? 4.5 : 3;
  const needs = `${large === null ? "even large text" : large ? "large text" : "text"} needs${aaa ? " at AAA" : ""}`;
  const failing = measured.filter(({ best }) => best < need);
  const grouped = Map.groupBy(
    failing,
    ({ pair }) => `${pair.text.written.text} ${pair.bg.written.text}`,
  );
  return [...grouped.values()].flatMap((group) => {
    const [first, second] = group;
    if (!first) {
      return [];
    }
    const { pair } = first;
    const ratio = ratioText(first.best, need);
    const qualifier =
      attempted < 2 || (second && ratioText(second.best, need) === ratio)
        ? ""
        : second
          ? ` in the light theme and ${ratioText(second.best, need)}:1 in the dark theme`
          : ` in the ${first.appearance} theme`;
    const other = measured.find(
      (entry) =>
        entry !== first &&
        entry.pair.text.written === pair.text.written &&
        entry.pair.bg.written === pair.bg.written,
    );
    const textChanges = other && !sameColors(first.text, other.text);
    const bgChanges = other && !sameColors(first.bg, other.bg);
    const because =
      !second && other && textChanges !== bgChanges
        ? `, because ${textChanges ? pair.text.written.text : pair.bg.written.text} changes with the theme and ${textChanges ? pair.bg.written.text : pair.text.written.text} does not`
        : "";
    return [
      {
        message: `${pair.text.written.text} on ${pair.bg.written.text} measures ${ratio}:1${qualifier}, under the ${need}:1 that ${needs}${because}.${suggestionOf(reading, group, measured, large === null ? (aaa ? 7 : 4.5) : need)}`,
        node:
          pair.text.written.node === pair.bg.written.node
            ? pair.text.written.node
            : null,
      },
    ];
  });
}

function stylesOf(attribute: Node) {
  const held = unwrapped(expressionOf(attribute));
  return held?.type === "ObjectExpression"
    ? (held.properties ?? []).flatMap((property) => keyOf(property) ?? [])
    : [];
}

export const textContrast = ratcheted(
  {
    appearances: option<string[]>({
      items: { enum: ["light", "dark"], type: "string" },
      type: "array",
    })(["light", "dark"]),
    functions: list(CLASS_FUNCTIONS),
    level: option<string>({ enum: ["AA", "AAA"], type: "string" })("AA"),
    theme: list(),
  },
  ({ file, isTest, options, project, report, source }): Visitor => {
    if (isTest) {
      return {};
    }
    const path = join(project.root, file);
    const [major = 0, minor = 0] = tailwindVersion(path) ?? [];
    const general = modelFor(
      project,
      options.theme,
      major * 1000 + minor,
      file,
    );
    const model = general && trustedModel(general, path);
    if (!model) {
      return {};
    }
    const reading: Reading = {
      functions: new Set(options.functions.filter((name) => name !== "cva")),
      level: options.level,
      model,
      openings: [],
      resolved: new Map(),
      source,
      styled: new Set(),
      tests: new Map(),
      written: options.functions,
    };
    const reported = new Set<string>();

    const inspect = (opening: Node) => {
      const element = opening.parent;
      const attribute = classAttribute(opening);
      if (
        !element ||
        !attribute ||
        isDisabled(opening) ||
        spreadMayReplaceClass(opening) ||
        styleSets(opening, STYLE_PAINTS) ||
        isCovered(reading, element) ||
        !rendersText(
          { facts: { tests: new Map(), values: new Map() }, reading },
          element,
        )
      ) {
        return;
      }
      const walk = walkOf(reading);
      const parts = partsOf(walk, valueNode(attribute));
      if (walk.unreadable) {
        return;
      }
      const large = largeOf(reading, parts, opening);
      const forced = forcedOf(reading, opening);
      for (const state of statesOf(reading, parts, walk.facts)) {
        const paints =
          state.exempt || !rendersText({ facts: state.facts, reading }, element)
            ? null
            : paintsOf(model, state.tokens);
        if (!paints) {
          continue;
        }
        const pairs = pairsOf(paints, walk.merged);
        const attempted = (["light", "dark"] as const).filter(
          (appearance) =>
            options.appearances.includes(appearance) &&
            (forced === null || forced === appearance) &&
            (appearance === "light" ||
              model.dark ||
              paints.dark.text.length + paints.dark.bg.length > 0),
        );
        const measured = attempted.flatMap((appearance) => {
          const pair = pairs[appearance];
          const found = pair && measure(reading, pair, appearance);
          return found ? [found] : [];
        });
        for (const { message, node } of reportsOf(
          reading,
          measured,
          attempted.length,
          large,
        )) {
          const at = node ?? attribute;
          const key = `${at.range?.join(":")}\n${message}`;
          if (!reported.has(key)) {
            reported.add(key);
            report({ message, node: at });
          }
        }
      }
    };

    return {
      CallExpression(node) {
        const [first] = node.arguments ?? [];
        if (
          nameOf(node.callee?.property) === "setProperty" &&
          typeof first?.value === "string" &&
          first.value.startsWith("--")
        ) {
          reading.styled.add(first.value);
        }
      },
      JSXAttribute(node) {
        if (attributeName(node) === "style") {
          for (const key of stylesOf(node)) {
            if (key.startsWith("--")) {
              reading.styled.add(key);
            }
          }
        }
      },
      JSXOpeningElement(node) {
        if (classAttribute(node)) {
          reading.openings.push(node);
        }
      },
      "Program:exit"() {
        for (const opening of reading.openings) {
          inspect(opening);
        }
      },
    };
  },
);
