import { join } from "node:path";

import { type Node, type Visitor } from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  classSites,
  tokensOf,
  variantsOf,
} from "../lib/classes.ts";
import { type Theme, themeOf } from "../lib/css.ts";
import { writtenClasses } from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindMajor } from "../lib/tailwind.ts";
import { themed, themeFiles } from "../lib/theme.ts";

interface Switches {
  media: boolean;
  selectors: string[];
}

type Mismatch =
  | { tokens: string | null; variant: string }
  | { tokens: string; variant: null };

const COLOR_TOKEN = /^--(?:color|background-color|text-color)-/;

const REFERENCE = /var\(\s*(--[\w-]+)/g;

const STYLE_ONLY_PACKAGES = new Set(["tw-animate-css", "tailwindcss-animate"]);

function normalized(atom: string) {
  const [, name] = /^\[class=(.+)\]$/.exec(atom) ?? [];
  return name === undefined ? atom : `.${name}`;
}

function colorTokens(theme: Theme) {
  const found = new Set<string>();
  const queue = [...theme.declared.keys()].filter((name) =>
    COLOR_TOKEN.test(name),
  );
  for (let name = queue.pop(); name !== undefined; name = queue.pop()) {
    if (found.has(name)) {
      continue;
    }
    found.add(name);
    for (const { value } of theme.declared.get(name) ?? []) {
      queue.push(
        ...[...value.matchAll(REFERENCE)].map(([, used = ""]) => used),
      );
    }
  }
  return found;
}

function tokenSwitches(theme: Theme): Switches {
  const selectors = new Set<string>();
  let media = false;
  for (const name of colorTokens(theme)) {
    for (const placed of theme.declared.get(name) ?? []) {
      if (placed.dark) {
        media ||= placed.media;
        for (const atom of placed.switches) {
          selectors.add(normalized(atom));
        }
      }
    }
  }
  return { media, selectors: [...selectors] };
}

function variantSwitches({ packages, variant }: Theme): Switches | null {
  if (variant) {
    return {
      media: variant.media,
      selectors: [...new Set(variant.selectors.map(normalized))],
    };
  }
  return [...packages].every((source) => STYLE_ONLY_PACKAGES.has(source))
    ? { media: true, selectors: [] }
    : null;
}

const mismatchOf = themed((sheets): Mismatch | null => {
  const theme = themeOf(sheets);
  if (!theme.tailwind || theme.config || theme.uncertain) {
    return null;
  }
  const variant = variantSwitches(theme);
  const tokens = tokenSwitches(theme);
  if (
    !variant ||
    (variant.media && tokens.media) ||
    tokens.selectors.some((atom) => variant.selectors.includes(atom))
  ) {
    return null;
  }
  const [wanted] = variant.selectors;
  const [switched = null] = tokens.selectors;
  if (wanted !== undefined) {
    return tokens.media || switched !== null
      ? { tokens: switched, variant: wanted }
      : null;
  }
  return variant.media && switched !== null
    ? { tokens: switched, variant: null }
    : null;
});

function named(atom: string) {
  return atom.startsWith(".") ? `the ${atom} class` : atom;
}

function messageOf(token: string, mismatch: Mismatch, sheet: string) {
  if (mismatch.variant === null) {
    const { tokens } = mismatch;
    return `${token} follows prefers-color-scheme, but the color tokens in ${sheet} switch with ${named(tokens)}, so someone who picks light on a dark system gets dark: classes on light tokens. Add @custom-variant dark (&:where(${tokens}, ${tokens} *)); to ${sheet}.`;
  }
  const { tokens, variant } = mismatch;
  if (tokens === null) {
    return `${token} follows ${named(variant)} from @custom-variant dark, but the color tokens in ${sheet} switch with prefers-color-scheme, so this class and the tokens disagree whenever the two differ. Write @custom-variant dark (@media (prefers-color-scheme: dark)); or move the dark tokens under ${variant}.`;
  }
  return `${token} follows ${named(variant)} from @custom-variant dark, but the color tokens in ${sheet} switch with ${named(tokens)}, so this class and the tokens disagree whenever only one of them is set. Write @custom-variant dark (&:where(${tokens}, ${tokens} *)); or move the dark tokens under ${variant}.`;
}

function isDark(token: string) {
  return variantsOf(token).some(
    (variant) => variant === "dark" || variant === "not-dark",
  );
}

function insideDarkClass(node: Node, functions: string[]) {
  for (let current = node.parent; current; current = current.parent) {
    if (
      current.type === "JSXElement" &&
      current.openingElement &&
      writtenClasses(current.openingElement, functions)?.includes("dark")
    ) {
      return true;
    }
  }
  return false;
}

export const darkVariantMatchesTheme = ratcheted(
  { functions: list(CLASS_FUNCTIONS), theme: list() },
  ({
    file,
    isTest,
    options: { functions, theme },
    project,
    report,
  }): Visitor => {
    const mismatch =
      !isTest && (tailwindMajor(join(project.root, file)) ?? 4) >= 4
        ? mismatchOf(project, theme, true, file)
        : null;
    if (!mismatch) {
      return {};
    }
    const [sheet = project.source("app/globals.css")] = themeFiles(
      project,
      theme,
      file,
    );
    return classSites(functions, (strings, { attribute }) => {
      for (const string of strings) {
        const token = tokensOf(string.text).find(isDark);
        if (token && !insideDarkClass(attribute ?? string.node, functions)) {
          report({
            message: messageOf(token, mismatch, sheet),
            node: string.node,
          });
        }
      }
    });
  },
);
