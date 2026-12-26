import type { Project } from "./paths.ts";
import { projectSheets } from "./theme.ts";

interface Declaration {
  context: readonly string[];
  property: string;
  value: string;
}

interface Statement {
  context: readonly string[];
  name: string;
  prelude: string;
}

interface Walked {
  declarations: Declaration[];
  statements: Statement[];
}

function squeezed(text: string) {
  return text.replaceAll(/\s+/g, " ").trim();
}

function settle(text: string, context: readonly string[], walked: Walked) {
  const written = squeezed(text);
  if (written.startsWith("@")) {
    const [, name = "", prelude = ""] =
      /^@([\w-]+)\s*(.*)$/.exec(written) ?? [];
    walked.statements.push({ context, name, prelude });
    return;
  }
  const colon = written.indexOf(":");
  if (colon > 0) {
    walked.declarations.push({
      context,
      property: written.slice(0, colon).trim(),
      value: written
        .slice(colon + 1)
        .replace(/!\s*important$/i, "")
        .trim(),
    });
  }
}

export function walk(css: string): Walked {
  const walked: Walked = { declarations: [], statements: [] };
  const context: string[] = [];
  let buffer = "";
  let depth = 0;
  let quote = "";
  for (let index = 0; index < css.length; index++) {
    const character = css[index] ?? "";
    if (character === "\\") {
      buffer += character + (css[index + 1] ?? "");
      index++;
      continue;
    }
    if (quote) {
      buffer += character;
      quote = character === quote ? "" : quote;
      continue;
    }
    if (character === "/" && css[index + 1] === "*") {
      const end = css.indexOf("*/", index + 2);
      index = end === -1 ? css.length : end + 1;
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
    } else if (character === "(" || character === "[") {
      depth++;
    } else if (character === ")" || character === "]") {
      depth = Math.max(0, depth - 1);
    } else if (depth === 0 && character === "{") {
      context.push(squeezed(buffer));
      buffer = "";
      continue;
    } else if (depth === 0 && (character === ";" || character === "}")) {
      settle(buffer, [...context], walked);
      buffer = "";
      if (character === "}") {
        context.pop();
      }
      continue;
    }
    buffer += character;
  }
  settle(buffer, [...context], walked);
  return walked;
}

export function splitTop(text: string) {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === "(" || character === "[") {
      depth++;
    } else if (character === ")" || character === "]") {
      depth--;
    } else if (character === "," && depth === 0) {
      parts.push(text.slice(start, index).trim());
      start = index + 1;
    }
  }
  parts.push(text.slice(start).trim());
  return parts.filter(Boolean);
}

export interface Switch {
  media: boolean;
  selectors: string[];
}

const NEGATION = /:not\((?:[^()]|\([^()]*\))*\)/g;

const ATOM =
  /\.(-?[_a-z][\w-]*)|\[\s*([\w-]+)\s*(?:[~|^$*]?=\s*(["']?)([^\]"']*)\3\s*(?:[is]\s*)?)?\]/gi;

const GLOBAL =
  /:root|:host(?:\([^)]*\))?|\bhtml\b|\bbody\b|\*|&|::?(?:before|after|backdrop)|:(?:where|is)\(|\)|[\s>+~,]/gi;

function atomsOf(selector: string) {
  return [...selector.matchAll(ATOM)].map(
    ([atom, className, attribute = "", , value]) =>
      className === undefined
        ? `[${attribute}${value === undefined ? "" : `=${value}`}]`
        : atom,
  );
}

function names(atom: string, scheme: "dark" | "light") {
  return new RegExp(
    `^(?:\\.(?:${scheme}|${scheme}-(?:mode|theme)|(?:mode|theme)-${scheme})|\\[[\\w-]+=${scheme}\\])$`,
    "i",
  ).test(atom);
}

function switchesOf(selector: string) {
  return atomsOf(selector.replaceAll(NEGATION, ""));
}

type Kind = "dark" | "global" | "scoped";

function selectorKind(selectorList: string, dark: readonly string[]) {
  const switches = new Set<string>();
  const kinds = splitTop(selectorList).map((selector): Kind => {
    const positive = selector.replaceAll(NEGATION, "");
    if (positive.replaceAll(ATOM, "").replaceAll(GLOBAL, "").trim()) {
      return "scoped";
    }
    const atoms = atomsOf(positive);
    const darkAtoms = atoms.filter(
      (atom) => dark.includes(atom) || names(atom, "dark"),
    );
    if (
      atoms.some((atom) => !darkAtoms.includes(atom) && !names(atom, "light"))
    ) {
      return "scoped";
    }
    for (const atom of darkAtoms) {
      switches.add(atom);
    }
    return darkAtoms.length > 0 ? "dark" : "global";
  });
  const kind: Kind = kinds.includes("global")
    ? "global"
    : kinds.every((each) => each === "dark")
      ? "dark"
      : "scoped";
  return { kind, switches: [...switches] };
}

interface Placement {
  conditional: boolean;
  dark: boolean;
  media: boolean;
  scoped: boolean;
  switches: string[];
  theme: "inline" | "plain" | null;
}

const IGNORED_AT_RULES = new Set([
  "counter-style",
  "custom-variant",
  "font-face",
  "font-feature-values",
  "font-palette-values",
  "keyframes",
  "page",
  "position-try",
  "property",
  "starting-style",
  "view-transition",
]);

const ALTERNATE_MEDIA =
  /\b(?:forced-colors|prefers-contrast|inverted-colors)\b/;

function mediaOf(query: string) {
  const lowered = query.toLowerCase();
  if (
    ALTERNATE_MEDIA.test(lowered) ||
    (/\bprint\b/.test(lowered) && !/\bscreen\b/.test(lowered))
  ) {
    return null;
  }
  const dark = /prefers-color-scheme\s*:\s*dark/.test(lowered);
  const rest = lowered
    .replaceAll(/\(\s*prefers-color-scheme\s*:\s*(?:dark|light)\s*\)/g, "")
    .replaceAll(/\b(?:only|screen|all|and)\b|[\s()]/g, "");
  return { conditional: rest !== "", dark };
}

function placementOf(
  context: readonly string[],
  variant: Switch | null,
): Placement | null {
  const placement: Placement = {
    conditional: false,
    dark: false,
    media: false,
    scoped: false,
    switches: [],
    theme: null,
  };
  const darkSwitches = variant?.selectors ?? [];
  for (const entry of context) {
    const [, rule, prelude = ""] = /^@([\w-]+)\s*(.*)$/.exec(entry) ?? [];
    if (rule === undefined) {
      const { kind, switches } = selectorKind(entry, darkSwitches);
      placement.scoped ||= kind === "scoped";
      if (kind === "dark") {
        placement.dark = true;
        placement.switches.push(...switches);
      }
      continue;
    }
    if (IGNORED_AT_RULES.has(rule)) {
      return null;
    }
    if (rule === "theme") {
      placement.theme = /\binline\b/.test(prelude) ? "inline" : "plain";
    } else if (rule === "media") {
      const media = mediaOf(prelude);
      if (!media) {
        return null;
      }
      placement.conditional ||= media.conditional;
      if (media.dark) {
        placement.dark = true;
        placement.media = true;
      }
    } else if (rule === "variant" && prelude === "dark") {
      placement.dark = true;
      placement.media ||= variant?.media ?? true;
      placement.switches.push(...darkSwitches);
    } else if (rule === "supports" || rule === "container") {
      placement.conditional = true;
    } else if (rule !== "layer") {
      placement.scoped = true;
    }
  }
  return placement;
}

function variantFrom(wrappers: readonly string[]): Switch {
  const media = wrappers.some((wrapper) =>
    /^@media\b.*prefers-color-scheme\s*:\s*dark/i.test(wrapper),
  );
  const selectors = wrappers
    .filter((wrapper) => !wrapper.startsWith("@"))
    .flatMap(switchesOf);
  return { media, selectors };
}

function darkVariantOf(walked: Walked[]): Switch | null {
  let found: Switch | null = null;
  for (const { statements } of walked) {
    for (const { context, name, prelude } of statements) {
      const defined = context.findLastIndex((entry) =>
        /^@custom-variant dark$/.test(entry),
      );
      if (name === "slot" && defined !== -1) {
        const wrappers = context.slice(defined + 1);
        const known: Switch = found ?? { media: false, selectors: [] };
        const next = variantFrom(wrappers);
        found = {
          media: known.media || next.media,
          selectors: [...known.selectors, ...next.selectors],
        };
      }
      const [, inner] =
        /^dark\s*\((.*)\)$/.exec(
          name === "custom-variant" ||
            (name === "variant" && context.length === 0)
            ? prelude
            : "",
        ) ?? [];
      if (inner !== undefined) {
        found = variantFrom([inner.trim()]);
      }
    }
  }
  return found;
}

export interface Placed extends Placement {
  value: string;
}

export interface Theme {
  classes: Map<string, Map<string, string>>;
  config: boolean;
  declared: Map<string, Placed[]>;
  packages: Set<string>;
  rootColorSchemes: string[];
  rootFontSizes: (string | null)[];
  scoped: Set<string>;
  sheets: number;
  tailwind: boolean;
  uncertain: boolean;
  variant: Switch | null;
}

const ROOT = /^(?::root|html)(?:\s*,\s*(?::root|html|:host))*$/;

const UTILITY = /^@utility (.+)$/;

const CLASS = /^\.(-?[_a-z][\w-]*)$/i;

function classesOf(context: readonly string[]) {
  const listed = context.flatMap((entry) => UTILITY.exec(entry)?.[1] ?? []);
  const plain = context.every(
    (entry) => !entry.startsWith("@") || entry.startsWith("@layer"),
  );
  if (plain) {
    for (const selector of splitTop(context.at(-1) ?? "")) {
      const [, name] = CLASS.exec(selector) ?? [];
      if (name !== undefined) {
        listed.push(name);
      }
    }
  }
  return listed;
}

function record(
  theme: Theme,
  context: readonly string[],
  property: string,
  value: string,
) {
  for (const name of classesOf(context)) {
    const set = theme.classes.get(name) ?? new Map<string, string>();
    set.set(property, value);
    theme.classes.set(name, set);
  }
}

function importOf(prelude: string) {
  const [, source = "", rest = ""] =
    /^(?:url\(\s*)?["']([^"']+)["']\s*\)?\s*(.*)$/.exec(prelude) ?? [];
  return {
    conditions: rest.replaceAll(/\blayer(?:\([^)]*\))?/g, "").trim(),
    source,
  };
}

function note(theme: Theme, { context, name, prelude }: Statement) {
  if (name === "import") {
    const { conditions, source } = importOf(prelude);
    theme.tailwind ||= /^tailwindcss(?:\/theme(?:\.css)?)?$/.test(source);
    theme.uncertain ||= source.startsWith(".") && conditions !== "";
    if (!/^(?:\.|tailwindcss(?:\/|$)|[a-z]+:)/.test(source)) {
      theme.packages.add(source);
    }
  }
  theme.config ||= name === "config" || name === "tailwind";
  if (name === "apply") {
    record(theme, context, "@apply", prelude);
  }
}

function place(theme: Theme, { context, property, value }: Declaration) {
  record(theme, context, property, value);
  if (
    (property === "color-scheme" || property === "font-size") &&
    ROOT.test(context.at(-1) ?? "")
  ) {
    const conditional = context
      .slice(0, -1)
      .some((entry) => !/^@layer\b/.test(entry));
    if (property === "color-scheme") {
      theme.rootColorSchemes.push(
        conditional ? "unknown" : value.toLowerCase(),
      );
    } else {
      theme.rootFontSizes.push(conditional ? null : value);
    }
  }
  const placement = property.startsWith("--")
    ? placementOf(context, theme.variant)
    : null;
  if (!placement) {
    return;
  }
  if (placement.scoped) {
    theme.scoped.add(property);
    return;
  }
  const placed = theme.declared.get(property) ?? [];
  placed.push({ ...placement, value });
  theme.declared.set(property, placed);
}

export function themeOf(sheets: readonly string[]): Theme {
  const walked = sheets.map(walk);
  const theme: Theme = {
    classes: new Map(),
    config: false,
    declared: new Map(),
    packages: new Set(),
    rootColorSchemes: [],
    rootFontSizes: [],
    scoped: new Set(),
    sheets: sheets.length,
    tailwind: false,
    uncertain: false,
    variant: darkVariantOf(walked),
  };
  for (const { declarations, statements } of walked) {
    for (const statement of statements) {
      note(theme, statement);
    }
    for (const declaration of declarations) {
      place(theme, declaration);
    }
  }
  return theme;
}

const ELEMENT = /^(?:[a-z][a-z\d-]*|\*|:root)$/;

const MATCHES = /^:(?:where|is)\((.+)\)$/;

export interface ElementStyle {
  elements: string[];
  property: string;
  value: string;
}

function elementsIn(selector: string) {
  return splitTop(selector.toLowerCase()).flatMap((part) => {
    const inner = MATCHES.exec(part)?.[1];
    return (inner === undefined ? [part] : splitTop(inner)).filter((name) =>
      ELEMENT.test(name),
    );
  });
}

function elementStylesOf(css: string) {
  const { declarations, statements } = walk(css);
  const styles: ElementStyle[] = [];
  const add = (context: readonly string[], property: string, value: string) => {
    const selectors = context.filter((entry) => !entry.startsWith("@"));
    const elements =
      selectors.length === 1 ? elementsIn(selectors[0] ?? "") : [];
    if (elements.length > 0) {
      styles.push({ elements, property, value });
    }
  };
  for (const { context, property, value } of declarations) {
    add(context, property.toLowerCase(), value);
  }
  for (const { context, name, prelude } of statements) {
    if (name === "apply") {
      add(context, "@apply", prelude);
    }
  }
  return styles;
}

const projects = new Map<string, { styles: ElementStyle[]; texts: string[] }>();

export function elementStyles(project: Project) {
  const texts = projectSheets(project);
  const key = `${project.root}\n${JSON.stringify(project.alias)}`;
  const known = projects.get(key);
  if (
    known?.texts.length === texts.length &&
    known.texts.every((text, index) => text === texts[index])
  ) {
    return known.styles;
  }
  const styles = texts.flatMap(elementStylesOf);
  projects.set(key, { styles, texts });
  return styles;
}
