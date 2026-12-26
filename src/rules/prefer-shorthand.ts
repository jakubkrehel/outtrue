import { join } from "node:path";

import { attributeName, type Node, valueNode } from "../lib/ast.ts";
import {
  classSites,
  IMPORTANT,
  type Site,
  tokenFix,
  tokensOf,
  utilityOf,
  variantOf,
} from "../lib/classes.ts";
import { expressionOf, keyOf, writtenClasses } from "../lib/elements.ts";
import { boolean, list } from "../lib/options.ts";
import { markupRule } from "../lib/template.ts";
import { tailwindVersion, type Version } from "../lib/tailwind.ts";

const SCREEN_HEIGHT = /^((?:min-|max-)?h)-screen$/;

const ARBITRARY_HEIGHT = /^((?:min-|max-)?h|size)-\[(.+)\]$/;

const STATIC_HEIGHT =
  /(?<!--[\w-]*)(?<=^|[\s"'(,*/+_])100vh(?=$|[\s"'),*/+_-])/g;

const DYNAMIC_HEIGHT = /^((?:min-|max-)?h|size)-(?:[dls]vh|\[.*\d[dls]vh.*\])$/;

const STYLE_HEIGHTS = new Set([
  "blockSize",
  "height",
  "maxBlockSize",
  "maxHeight",
  "minBlockSize",
  "minHeight",
]);

const ARBITRARY_Z = /^z-\[(-?)0*(\d+)\]$/;

const SIZE_VALUE =
  /^(?:\d+(?:\.\d+)?|\d+\/\d+|px|full|auto|min|max|fit|\[.+\]|\(.+\))!?$/;

const SIZING = /^(?:w|h|size)-/;

interface Checks {
  square: boolean;
  zIndex: boolean;
}

interface Shorthand {
  edits?: Record<string, string>;
  message: string;
}

function namesDvh(root: string, version: Version) {
  const [major = 0, minor = 0] = version ?? [];
  return major >= 4 || (major === 3 && minor >= 4 && root !== "size");
}

function hasSize(version: Version) {
  const [major = 4, minor = 0] = version ?? [];
  return major > 3 || (major === 3 && minor >= 4);
}

function dynamicHeight(utility: string, version: () => Version) {
  const screen = SCREEN_HEIGHT.exec(utility)?.[1];
  if (screen) {
    const known = version();
    const named = namesDvh(screen, known);
    const legacy = !named && known?.[0] === 3;
    return {
      exact: named || legacy,
      root: screen,
      utility: legacy ? `${screen}-[100dvh]` : `${screen}-dvh`,
    };
  }
  const [, root = "", value = ""] = ARBITRARY_HEIGHT.exec(utility) ?? [];
  const dynamic = value.replaceAll(STATIC_HEIGHT, "100dvh");
  if (dynamic === value || (root === "size" && !hasSize(version()))) {
    return null;
  }
  return {
    exact: true,
    root,
    utility:
      dynamic === "100dvh" && namesDvh(root, version())
        ? `${root}-dvh`
        : `${root}-[${dynamic}]`,
  };
}

function isDecorative(tokens: string[]) {
  return (
    tokens.includes("fixed") &&
    tokens.some(
      (token) =>
        token === "pointer-events-none" ||
        token.startsWith("-z-") ||
        /^z-\[-0*[1-9]\d*\]$/.test(token),
    )
  );
}

function isImportant(token: string) {
  const utility = token.slice(variantOf(token).length);
  return utility.startsWith("!") || utility.endsWith("!");
}

function overrides(written: string, dynamic: string, last: boolean) {
  if (variantOf(written) || variantOf(dynamic)) {
    return false;
  }
  if (isImportant(written) !== isImportant(dynamic)) {
    return isImportant(written);
  }
  // Tailwind writes the utilities of one property in class-name order, so the later name is the one that applies.
  return last && utilityOf(written) > utilityOf(dynamic);
}

function isFallback(
  token: string,
  root: string,
  tokens: string[],
  merged: boolean,
) {
  return tokens.some(
    (other) =>
      DYNAMIC_HEIGHT.exec(utilityOf(other))?.[1] === root &&
      !overrides(
        token,
        other,
        !merged || tokens.lastIndexOf(token) > tokens.lastIndexOf(other),
      ),
  );
}

function fullHeights(
  text: string,
  site: Site,
  version: () => Version,
): Shorthand[] {
  const { tokens } = site;
  if (isDecorative(tokens)) {
    return [];
  }
  // A function such as cn may merge the classes and keep the one written last, so outside a plain string the static height has to come last too.
  const merged = expressionOf(site.attribute)?.type !== "Literal";
  return tokensOf(text).flatMap((token) => {
    const variant = variantOf(token);
    const [, before = "", utility = "", after = ""] =
      IMPORTANT.exec(token.slice(variant.length)) ?? [];
    const found = dynamicHeight(utility, version);
    if (!found || isFallback(token, found.root, tokens, merged)) {
      return [];
    }
    const replacement = `${variant}${before}${found.utility}${after}`;
    return [
      {
        ...(found.exact && { edits: { [token]: replacement } }),
        message: `${token} ignores mobile browser chrome. Use ${replacement}.`,
      },
    ];
  });
}

function shorthands(
  text: string,
  checks: Checks,
  version: () => Version,
  sized: Map<string, number>,
) {
  const found: Shorthand[] = [];
  const widths = new Map<string, { token: string; variant: string }>();
  const heights = new Map<string, string>();
  for (const token of tokensOf(text)) {
    const variant = variantOf(token);
    const utility = token.slice(variant.length);
    const z = ARBITRARY_Z.exec(utility);
    if (
      z &&
      checks.zIndex &&
      ((version()?.[0] ?? 4) >= 4 || /^(?:0|[1-5]0)$/.test(z[2] ?? ""))
    ) {
      const bare = `${variant}${z[1]}z-${z[2]}`;
      found.push({
        edits: { [token]: bare },
        message: `${token} wraps a z-index in brackets. Use ${bare}.`,
      });
    }
    if (utility.startsWith("w-")) {
      widths.set(`${variant}${utility.slice(2)}`, { token, variant });
    } else if (utility.startsWith("h-")) {
      heights.set(`${variant}${utility.slice(2)}`, token);
    }
  }
  for (const [key, { token, variant }] of checks.square ? widths : []) {
    const value = key.slice(variant.length);
    const height = heights.get(key);
    if (height && SIZE_VALUE.test(value) && hasSize(version())) {
      const safe = sized.get(variant) === 2;
      found.push({
        ...(safe && {
          edits: { [height]: "", [token]: `${variant}size-${value}` },
        }),
        message: `${variant}w-${value} ${variant}h-${value} set both dimensions. Use ${variant}size-${value}.`,
      });
    }
  }
  return found;
}

function styleValue(properties: Node[], name: string) {
  const property = properties.find((held) => keyOf(held) === name);
  const value = valueNode(property);
  if (value?.type === "UnaryExpression" && value.operator === "-") {
    return typeof value.argument?.value === "number"
      ? -value.argument.value
      : undefined;
  }
  return value?.type === "Literal" ? value.value : undefined;
}

function isDecorativeStyle(properties: Node[]) {
  const zIndex = styleValue(properties, "zIndex");
  return (
    styleValue(properties, "position") === "fixed" &&
    (styleValue(properties, "pointerEvents") === "none" ||
      (typeof zIndex === "number" && zIndex < 0))
  );
}

export const preferShorthand = markupRule(
  {
    dvh: boolean(true),
    functions: list(),
    square: boolean(true),
    zIndex: boolean(true),
  },
  ({
    file,
    options: { dvh, functions, square, zIndex },
    project: { root },
    report,
    source,
  }) => {
    let version: [Version] | undefined;
    const versionOf = () =>
      (version ??= [tailwindVersion(join(root, file))])[0];
    const sites = classSites(functions, (strings, site) => {
      const sized = new Map<string, number>();
      for (const token of site.tokens) {
        if (SIZING.test(utilityOf(token))) {
          const variant = variantOf(token);
          sized.set(variant, (sized.get(variant) ?? 0) + 1);
        }
      }
      for (const string of strings) {
        for (const { edits, message } of [
          ...(dvh ? fullHeights(string.text, site, versionOf) : []),
          ...shorthands(string.text, { square, zIndex }, versionOf, sized),
        ]) {
          report({
            fix: edits ? tokenFix(string, edits) : undefined,
            message,
            node: string.node,
          });
        }
      }
    });
    const reportStyle = (attribute: Node) => {
      const style = expressionOf(attribute);
      const properties =
        style?.type === "ObjectExpression" ? (style.properties ?? []) : [];
      const opening = attribute.parent;
      if (
        isDecorativeStyle(properties) ||
        (opening && isDecorative(writtenClasses(opening, functions) ?? []))
      ) {
        return;
      }
      for (const property of properties) {
        const name = keyOf(property);
        const value = valueNode(property);
        if (
          name === null ||
          !STYLE_HEIGHTS.has(name) ||
          value?.type !== "Literal" ||
          typeof value.value !== "string"
        ) {
          continue;
        }
        const written = source.getText(value);
        const dynamic = written.replaceAll(STATIC_HEIGHT, "100dvh");
        const range = value.range;
        if (dynamic !== written && range) {
          report({
            fix: (fixer) => fixer.replaceTextRange(range, dynamic),
            message: `${name}: ${written} ignores mobile browser chrome. Use ${name}: ${dynamic}.`,
            node: value,
          });
        }
      }
    };
    return {
      ...sites,
      JSXAttribute(node: Node) {
        sites["JSXAttribute"]?.(node);
        if (dvh && attributeName(node) === "style") {
          reportStyle(node);
        }
      },
    };
  },
);
