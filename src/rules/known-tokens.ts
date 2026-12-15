import { join } from "node:path";

import {
  CLASS_FUNCTIONS,
  classSites,
  COLOR_ROOTS,
  PALETTE,
  tokensOf,
  utilityOf,
  variantOf,
} from "../lib/classes.ts";
import { readFresh } from "../lib/files.ts";
import { boolean, list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindMajor } from "../lib/tailwind.ts";
import { styleFiles, themed, uncommented } from "../lib/theme.ts";

const DEFAULT_STEPS = [
  "50",
  "100",
  "200",
  "300",
  "400",
  "500",
  "600",
  "700",
  "800",
  "900",
  "950",
];

const NEWER_PALETTE = ["mauve", "mist", "olive", "taupe"];

const KEYWORDS = new Set([
  "black",
  "current",
  "inherit",
  "none",
  "transparent",
  "white",
]);

const THEME_COLOR = /--color-([a-z][a-z-]*?)-(\d{1,4})\s*:/g;

const PROPERTY = /--([a-z][\w-]*)\s*:/gi;

const RESET = /--(?:color-)?\*\s*:\s*initial\b/;

const LEGACY =
  /@(?:tailwind|config)\b|@import\s+(?:url\(\s*)?["']tailwindcss\/(?:base|components)(?:\.css)?["']/;

const PREFIXED = /@import\s+(?:url\(\s*)?["']tailwindcss["'][^;]*\bprefix\(/;

const PLUGIN = /@plugin\s+["']([^"']+)["']/g;

const UTILITY = /@utility\s+([^\s{]+)/g;

const SELECTOR = /\.(-?[_a-z][\w-]*)/gi;

const PLUGINS = new Set([
  "@tailwindcss/aspect-ratio",
  "@tailwindcss/container-queries",
  "@tailwindcss/forms",
  "@tailwindcss/typography",
  "easing-gradients",
  "tailwindcss-animate",
]);

const PACKAGES = /^(?:tw-animate-css|shadcn|katex)(?:\/|$)/;

const ROOT =
  /^(ring-offset|inset-ring|inset-shadow|drop-shadow|text-shadow|border-(?:[xytrblse]|bs|be)|text|bg|border|ring|outline|fill|stroke|divide|decoration|shadow|from|via|to|placeholder|caret|accent)-(.+)$/;

const GRADIENT: [string[], string[]] = [
  ["background-color"],
  ["gradient-color-stop-positions"],
];

const SPACES: Record<string, [colors: string[], others: string[]]> = {
  accent: [["accent-color"], []],
  bg: [["background-color"], ["background-image"]],
  border: [["border-color"], ["border-width"]],
  caret: [["caret-color"], []],
  decoration: [["text-decoration-color"], ["text-decoration-thickness"]],
  divide: [["divide-color", "border-color"], []],
  "drop-shadow": [["drop-shadow-color"], ["drop-shadow"]],
  fill: [["fill"], []],
  from: GRADIENT,
  "inset-ring": [["ring-color"], ["ring-width"]],
  "inset-shadow": [["box-shadow-color"], ["inset-shadow"]],
  outline: [["outline-color"], ["outline-width"]],
  placeholder: [["placeholder-color"], []],
  ring: [["ring-color"], ["ring-width"]],
  "ring-offset": [["ring-offset-color"], ["ring-offset-width"]],
  shadow: [["box-shadow-color"], ["shadow"]],
  stroke: [["stroke"], ["stroke-width"]],
  text: [["text-color"], ["text"]],
  "text-shadow": [["text-shadow-color"], ["text-shadow"]],
  to: GRADIENT,
  via: GRADIENT,
};

const NAMESPACES = [
  ...new Set(["color", ...Object.values(SPACES).flat(2)]),
].toSorted((a, b) => b.length - a.length);

const CORE: Record<string, RegExp> = {
  accent: /^auto$/,
  bg: /^(?:auto|blend-.+|bottom|center|clip-.+|conic(?:-.+)?|contain|cover|fixed|gradient-to-.+|left|linear-.+|local|no-repeat|none|origin-.+|position-.+|radial(?:-.+)?|repeat(?:-.+)?|right|scroll|size-.+|top|(?:bottom|top)-(?:left|right)|(?:left|right)-(?:bottom|top))$/,
  border:
    /^(?:[xytrblse]|bs|be|collapse|dashed|dotted|double|hidden|none|separate|solid|spacing(?:-.+)?)$/,
  caret: /^auto$/,
  decoration:
    /^(?:auto|clone|dashed|dotted|double|from-font|slice|solid|wavy)$/,
  divide: /^(?:dashed|dotted|double|none|solid|[xy](?:-.+)?)$/,
  "drop-shadow": /^(?:lg|md|none|sm|xl|xs)$/,
  fill: /^none$/,
  "inset-shadow": /^(?:initial|none|sm|xs)$/,
  outline: /^(?:dashed|dotted|double|hidden|none|offset-.+|solid)$/,
  ring: /^inset$/,
  shadow: /^(?:initial|inner|lg|md|none|sm|xl|xs)$/,
  stroke: /^none$/,
  text: /^(?:balance|base|center|clip|ellipsis|end|justify|left|lg|nowrap|pretty|right|sm|start|wrap|xl|xs)$/,
  "text-shadow": /^(?:initial|lg|md|none|sm|xs)$/,
  via: /^none$/,
};

interface Defined {
  classes: Set<string>;
  prefixes: string[];
  utilities: Set<string>;
}

interface Theme extends Defined {
  colors: Set<string>;
  complete: boolean;
  found: boolean;
  legacy: boolean;
  names: Map<string, Set<string>>;
  prefixed: boolean;
  scales: Map<string, Set<string>>;
}

function definedIn(sheets: string[]): Defined {
  const prefixes: string[] = [];
  const utilities = new Set<string>();
  for (const css of sheets) {
    for (const [, name = ""] of css.matchAll(UTILITY)) {
      if (name.endsWith("-*")) {
        prefixes.push(name.slice(0, -1));
      } else {
        utilities.add(name);
      }
    }
  }
  return {
    classes: new Set(
      sheets.flatMap((css) =>
        [...css.matchAll(SELECTOR)].map(([, name = ""]) => name),
      ),
    ),
    prefixes,
    utilities,
  };
}

const themeOf = themed((written, defaults: boolean, unresolved): Theme => {
  const sheets = written.map(uncommented);
  const palette =
    defaults && sheets.length > 0 && !sheets.some((css) => RESET.test(css));
  const scales = new Map<string, Set<string>>();
  for (const scale of palette ? [...PALETTE, ...NEWER_PALETTE] : []) {
    scales.set(scale, new Set(DEFAULT_STEPS));
  }
  const names = new Map<string, Set<string>>();
  for (const css of sheets) {
    for (const [, scale = "", step = ""] of css.matchAll(THEME_COLOR)) {
      scales.set(scale, (scales.get(scale) ?? new Set()).add(step));
    }
    for (const [, property = ""] of css.matchAll(PROPERTY)) {
      for (const namespace of NAMESPACES) {
        if (property.startsWith(`${namespace}-`)) {
          const name = property.slice(namespace.length + 1);
          names.set(namespace, (names.get(namespace) ?? new Set()).add(name));
        }
      }
    }
  }
  const plugins = sheets.flatMap((css) =>
    [...css.matchAll(PLUGIN)].map(([, plugin = ""]) => plugin),
  );
  return {
    ...definedIn(sheets),
    colors: new Set([
      ...(names.get("color") ?? []),
      ...[...scales].flatMap(([scale, steps]) =>
        [...steps].map((step) => `${scale}-${step}`),
      ),
    ]),
    complete:
      plugins.every((plugin) => PLUGINS.has(plugin)) &&
      unresolved.every((specifier) => PACKAGES.test(specifier)),
    found: sheets.length > 0,
    legacy: sheets.some((css) => LEGACY.test(css)),
    names,
    prefixed: sheets.some((css) => PREFIXED.test(css)),
    scales,
  };
});

const projects = new Map<
  string,
  { defined: Defined; texts: (string | null)[] }
>();

function definedUnder(root: string) {
  const texts = styleFiles(root).map(readFresh);
  const known = projects.get(root);
  if (
    known?.texts.length === texts.length &&
    known.texts.every((text, index) => text === texts[index])
  ) {
    return known.defined;
  }
  const defined = definedIn(
    texts.flatMap((text) => (text === null ? [] : [uncommented(text)])),
  );
  projects.set(root, { defined, texts });
  return defined;
}

const STEPPED = /^(.*?)(-\d+)?$/;

function edits(from: string, to: string) {
  const rows = [Array.from({ length: to.length + 1 }, (_, index) => index)];
  for (let row = 1; row <= from.length; row++) {
    const above = rows[row - 1] ?? [];
    const current = [row];
    for (let column = 1; column <= to.length; column++) {
      const swapped =
        row > 1 &&
        column > 1 &&
        from[row - 1] === to[column - 2] &&
        from[row - 2] === to[column - 1];
      current[column] = Math.min(
        (above[column] ?? 0) + 1,
        (current[column - 1] ?? 0) + 1,
        (above[column - 1] ?? 0) + (from[row - 1] === to[column - 1] ? 0 : 1),
        swapped
          ? (rows[row - 2]?.[column - 2] ?? 0) + 1
          : Number.POSITIVE_INFINITY,
      );
    }
    rows.push(current);
  }
  return rows[from.length]?.[to.length] ?? 0;
}

function typoOf(name: string, colors: Set<string>) {
  const [, word = "", step = ""] = STEPPED.exec(name) ?? [];
  const matches =
    word.length < 3
      ? []
      : [...colors].filter((color) => {
          const [, other = "", otherStep = ""] = STEPPED.exec(color) ?? [];
          return (
            otherStep === step &&
            other[0] === word[0] &&
            Math.abs(other.length - word.length) <= 1 &&
            edits(word, other) === 1
          );
        });
  return matches.length === 1 ? matches[0] : undefined;
}

function isDefined(defined: Defined, utility: string) {
  return (
    defined.utilities.has(utility) ||
    defined.classes.has(utility) ||
    defined.prefixes.some((prefix) => utility.startsWith(prefix))
  );
}

function colorsFor(theme: Theme, base: string) {
  const colors = new Set(theme.colors);
  for (const space of SPACES[base]?.[0] ?? []) {
    for (const name of theme.names.get(space) ?? []) {
      colors.add(name);
    }
  }
  return colors;
}

export const knownTokens = ratcheted(
  { defaults: boolean(true), functions: list(CLASS_FUNCTIONS), theme: list() },
  ({
    file,
    options: { defaults, functions, theme: given },
    project,
    report,
  }) => {
    const theme = themeOf(project, given, defaults, file);
    if (
      !theme.found ||
      !theme.complete ||
      theme.legacy ||
      (tailwindMajor(join(project.root, file)) ?? 4) < 4
    ) {
      return {};
    }
    const inSpace = (base: string, name: string) =>
      (SPACES[base] ?? [[], []])
        .flat()
        .some((space) => theme.names.get(space)?.has(name));
    const step =
      theme.scales.size > 0
        ? new RegExp(
            `^(${COLOR_ROOTS})-(${[...theme.scales.keys()].join("|")})-(\\d{1,4})(?:/.+)?$`,
          )
        : null;
    const missingStep = (written: string) => {
      const [, root = "", scale = "", number = ""] =
        step?.exec(utilityOf(written)) ?? [];
      const steps = theme.scales.get(scale);
      const base = root.startsWith("border") ? "border" : root;
      if (!steps || steps.has(number) || inSpace(base, `${scale}-${number}`)) {
        return null;
      }
      const listed = [...steps]
        .toSorted((a, b) => Number(a) - Number(b))
        .join(", ");
      return `${written} names a step the theme does not define, so it renders nothing. ${scale} has ${listed}.`;
    };
    const unknownColor = (written: string) => {
      const [, root = "", value = ""] = ROOT.exec(utilityOf(written)) ?? [];
      const [name = ""] = value.split("/");
      const base = root.startsWith("border-") ? "border" : root;
      const utility = `${root}-${name}`;
      if (
        theme.prefixed ||
        !(root && name) ||
        /^[\d[(]|[[(]/.test(name) ||
        KEYWORDS.has(name) ||
        CORE[base]?.test(name) ||
        theme.colors.has(name) ||
        inSpace(base, name) ||
        theme.scales.has(/^(.+)-\d+$/.exec(name)?.[1] ?? "") ||
        isDefined(theme, utility) ||
        isDefined(definedUnder(project.root), utility)
      ) {
        return null;
      }
      const colors = colorsFor(theme, base);
      const variant = variantOf(written);
      const rewritten = (color: string) =>
        `${variant}${written.slice(variant.length).replace(utility, `${root}-${color}`)}`;
      const lead = `${written} names a color the theme does not define, so it renders nothing.`;
      const typo = typoOf(name, colors);
      if (typo) {
        return `${lead} Write ${rewritten(typo)}.`;
      }
      const segments = name.split("-");
      const [first = ""] = segments;
      const steps = theme.scales.get(first);
      if (steps) {
        const listed = [...steps]
          .toSorted((a, b) => Number(a) - Number(b))
          .join(", ");
        return `${lead} ${first} has ${listed}.`;
      }
      if (
        [...colors].some((color) => color.split("-")[0] === first) ||
        PALETTE.includes(first) ||
        NEWER_PALETTE.includes(first)
      ) {
        return `${lead} Add --color-${name} to the theme, or write a color it defines.`;
      }
      const suffix = segments.findIndex(
        (_segment, index) =>
          index > 0 &&
          (segments[index - 1]?.length ?? 0) > 2 &&
          colors.has(segments.slice(index).join("-")),
      );
      return suffix > 0
        ? `${lead} Write ${rewritten(segments.slice(suffix).join("-"))}, or add --color-${name} to the theme.`
        : null;
    };
    return classSites(functions, (strings) => {
      for (const { node, text } of strings) {
        for (const written of tokensOf(text)) {
          const message = missingStep(written) ?? unknownColor(written);
          if (message) {
            report({ message, node });
          }
        }
      }
    });
  },
  "classes",
);
