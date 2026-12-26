import { join } from "node:path";

import {
  attributeName,
  elementOf,
  isClassAttribute,
  nameOf,
  type Node,
  valueNode,
} from "../lib/ast.ts";
import {
  classSites,
  PLACEMENT_ROOTS,
  tokenFix,
  tokensOf,
  utilityOf,
  variantOf,
} from "../lib/classes.ts";
import { themeOf } from "../lib/css.ts";
import { pixels as lengthPixels, remOf } from "../lib/font-size.ts";
import { themed } from "../lib/theme.ts";
import { expressionOf, holders } from "../lib/elements.ts";
import { importsFrom, STATIC_RENDERERS } from "../lib/imports.ts";
import { list, number } from "../lib/options.ts";
import { markupRule } from "../lib/template.ts";
import { tailwindVersion, type Version } from "../lib/tailwind.ts";
import { COLOR, COLOR_FUNCTIONS, pixels } from "../lib/values.ts";

const NUMBER_SIGN = /^#\d+$/;

const COLOR_ATTRIBUTES = new Set([
  "color",
  "fill",
  "flood-color",
  "floodColor",
  "lighting-color",
  "lightingColor",
  "stop-color",
  "stopColor",
  "stroke",
]);

const REFERENCE_ATTRIBUTES = new Set([
  "action",
  "aria-activedescendant",
  "aria-controls",
  "aria-describedby",
  "aria-details",
  "aria-errormessage",
  "aria-flowto",
  "aria-labelledby",
  "aria-owns",
  "content",
  "form",
  "formAction",
  "headers",
  "href",
  "htmlFor",
  "id",
  "itemID",
  "itemRef",
  "key",
  "list",
  "name",
  "poster",
  "src",
  "to",
  "xlinkHref",
]);

const MASKS = new Set(["clipPath", "mask"]);

const COLOR_INSIDE = new RegExp(
  String.raw`#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])|(?:${COLOR_FUNCTIONS})\(`,
  "i",
);

const NOT_CSS = /url\([^)]*\)|'[^']*'|"[^"]*"/g;

const ARBITRARY = /^([a-z][a-z\d-]*)-\[(.+)\](\/.+)?$/;

const ARBITRARY_PROPERTY = /^\[([a-z][a-z-]*):(.+)\]$/;

const SPACING_ROOTS = new Set([
  ...PLACEMENT_ROOTS,
  "p",
  "px",
  "py",
  "pt",
  "pr",
  "pb",
  "pl",
  "ps",
  "pe",
  "gap",
  "gap-x",
  "gap-y",
  "space-x",
  "space-y",
  "translate-x",
  "translate-y",
  "indent",
]);

const WIDTH_ROOTS = new Set([
  "ring",
  "inset-ring",
  "ring-offset",
  "border",
  "border-x",
  "border-y",
  "border-t",
  "border-r",
  "border-b",
  "border-l",
  "border-s",
  "border-e",
  "outline",
  "outline-offset",
  "divide-x",
  "divide-y",
  "decoration",
  "underline-offset",
]);

const PERCENT = /^-?\d+(?:\.\d+)?%$/;

const FULL_VIEWPORT = /^100([dls]vh)$/;

const FRACTIONS = new Map([
  [20, "1/5"],
  [25, "1/4"],
  [40, "2/5"],
  [50, "1/2"],
  [60, "3/5"],
  [75, "3/4"],
  [80, "4/5"],
  [100, "full"],
]);

const OFFSETS =
  /^(?:inset(?:-[xy])?|top|right|bottom|left|start|end|translate-[xy])$/;

const LOGICAL_OFFSETS = /^inset-(?:[se]|b[se])$/;

const SIZES = /^(?:(?:min-|max-)?[wh]|basis)$/;

const LOGICAL_SIZES = /^(?:min-|max-)?(?:inline|block)$/;

const BOUNDS = /^(?:min|max)-/;

const FIFTHS = /^(?:w|h|size|basis)$/;

const HEIGHTS = /^(?:min-|max-)?h$/;

const LOGICAL_HEIGHTS = /^(?:min-|max-)?block$/;

const SIGNED = /^(!?)(-?)(.*)$/;

function since([major, minor]: [number, number], from: number, to: number) {
  return major > from || (major === from && minor >= to);
}

function isOffset(root: string, version: [number, number]) {
  return (
    OFFSETS.test(root) ||
    (version[0] >= 4 && root === "translate") ||
    (since(version, 4, 2) && LOGICAL_OFFSETS.test(root))
  );
}

function isSize(root: string, version: [number, number]) {
  return (
    SIZES.test(root) ||
    (root === "size" && since(version, 3, 4)) ||
    (since(version, 4, 2) && LOGICAL_SIZES.test(root))
  );
}

function fractionOf(root: string, value: string, version: [number, number]) {
  const name = FRACTIONS.get(Math.abs(Number.parseFloat(value)));
  if (!(name && (isOffset(root, version) || isSize(root, version)))) {
    return undefined;
  }
  return version[0] >= 4 ||
    name === "full" ||
    (!BOUNDS.test(root) && (!name.endsWith("/5") || FIFTHS.test(root)))
    ? name
    : undefined;
}

function viewportOf(root: string, value: string, version: [number, number]) {
  const supported =
    version[0] >= 4
      ? HEIGHTS.test(root) ||
        root === "size" ||
        (since(version, 4, 2) && LOGICAL_HEIGHTS.test(root))
      : since(version, 3, 4) && HEIGHTS.test(root);
  return supported ? FULL_VIEWPORT.exec(value)?.[1] : undefined;
}

function namedLength(
  token: string,
  root: string,
  value: string,
  version: Version,
) {
  if (!version || version[0] < 3) {
    return null;
  }
  const variant = variantOf(token);
  const [, important, negated, written = ""] =
    SIGNED.exec(token.slice(variant.length)) ?? [];
  const negative = value.startsWith("-");
  if (
    (negated && negative) ||
    ((negated || negative) && !isOffset(root, version))
  ) {
    return null;
  }
  const name = PERCENT.test(value)
    ? fractionOf(root, value, version)
    : viewportOf(root, value, version);
  if (!name) {
    return null;
  }
  const replacement = `${variant}${important}${negative ? "-" : negated}${written.replace(`[${value}]`, name)}`;
  return {
    message: `${token} hardcodes a length. ${value} is ${replacement}.`,
    replacement,
  };
}

const spacingScale = themed((sheets, configured: number, unresolved) => {
  const { declared, scoped, rootFontSizes, config, uncertain } =
    themeOf(sheets);
  const rem = remOf(rootFontSizes);
  const steps = new Set(declared.get("--spacing")?.map(({ value }) => value));
  const [step] = steps;
  const ambiguous =
    config ||
    uncertain ||
    unresolved.length > 0 ||
    declared
      .get("--spacing")
      ?.some(({ conditional, dark }) => conditional || dark) ||
    steps.size > 1 ||
    scoped.has("--spacing") ||
    declared.has("--*") ||
    declared.has("--spacing-*");
  const spacing = ambiguous
    ? null
    : step === undefined
      ? Number.isNaN(configured)
        ? lengthPixels("0.25rem", rem)
        : configured
      : lengthPixels(step, rem);
  return { spacing, rem, declared, scoped };
});

type Scale = ReturnType<typeof spacingScale>;

function stepOf(root: string, length: string, scale: () => Scale) {
  const size = lengthPixels(length, scale().rem);
  if (size === null) return null;
  if (WIDTH_ROOTS.has(root)) {
    return length.endsWith("px") && Number.isInteger(size)
      ? { name: String(size), scale: "" }
      : null;
  }
  const { spacing, declared, scoped } = scale();
  if (spacing === null || spacing <= 0) return null;
  const step = size / spacing;
  const name = size === 1 ? "px" : String(step);
  const namespaces =
    root === "w" ? ["spacing", "width", "container"] : ["spacing"];
  if (
    namespaces.some(
      (space) =>
        declared.has(`--${space}-${name}`) || scoped.has(`--${space}-${name}`),
    )
  )
    return null;
  return SPACING_ROOTS.has(root) && Number.isInteger(step * 4)
    ? {
        name,
        scale: " on the spacing scale",
      }
    : null;
}

function rawValue(
  token: string,
  scale: () => Scale,
  version: () => Version,
): { message: string; replacement?: string } | null {
  const utility = utilityOf(token);
  const [, name = "", property] = ARBITRARY_PROPERTY.exec(utility) ?? [];
  const match = ARBITRARY.exec(utility);
  if (!(match || property)) {
    return null;
  }
  const [, root = name, value = property ?? ""] = match ?? [];
  if (value.includes("var(") || value.startsWith("--") || root === "content") {
    return null;
  }
  const css = value.replaceAll(NOT_CSS, "");
  if (!root.startsWith("mask") && (COLOR.test(css) || COLOR_INSIDE.test(css))) {
    return {
      message: `${token} hardcodes a color. Use a color token, or add one to the theme.`,
    };
  }
  if (
    match &&
    !match[3] &&
    (PERCENT.test(value) || FULL_VIEWPORT.test(value))
  ) {
    return namedLength(token, root, value, version());
  }
  if (property || Number.isNaN(pixels(value))) {
    return null;
  }
  const step = stepOf(root, value, scale);
  if (step) {
    const variant = variantOf(token);
    const replacement = `${variant}${token.slice(variant.length).replace(`[${value}]`, step.name)}`;
    return {
      message: `${token} hardcodes a length. ${value} is ${replacement}${step.scale}.`,
      replacement,
    };
  }
  return {
    message: `${token} hardcodes a length. Use a step from the scale, or add a token to the theme.`,
  };
}

function isMasked(attribute: Node) {
  const opening = attribute.parent;
  return (
    opening !== undefined &&
    [opening, ...holders(opening)].some((held) =>
      MASKS.has(nameOf(elementOf(held)) ?? ""),
    )
  );
}

const TEXT_ATTRIBUTES = [
  "alt",
  "aria-description",
  "aria-label",
  "defaultValue",
  "label",
  "placeholder",
  "title",
  "value",
];

export const noRawValues = markupRule(
  {
    exempt: list(STATIC_RENDERERS),
    functions: list(),
    spacing: number(),
    theme: list(),
    text: list(TEXT_ATTRIBUTES),
  },
  ({
    file,
    isTest,
    options: { exempt, functions, spacing, theme, text: textAttributes },
    project,
    report,
  }) => {
    if (isTest) {
      return {};
    }
    const { root } = project;
    let scale: Scale | undefined;
    const scaleOf = () =>
      (scale ??= spacingScale(project, theme, spacing ?? Number.NaN, file));
    let exempted = false;
    let version: [Version] | undefined;
    const versionOf = () =>
      (version ??= [tailwindVersion(join(root, file))])[0];
    const sites = classSites(functions, (strings) => {
      if (exempted) {
        return;
      }
      for (const string of strings) {
        for (const token of tokensOf(string.text)) {
          const found = rawValue(token, scaleOf, versionOf);
          if (found) {
            report({
              fix: found.replacement
                ? tokenFix(string, { [token]: found.replacement })
                : undefined,
              message: found.message,
              node: string.node,
            });
          }
        }
      }
    });
    const reportColor = (node: Node | undefined, paints = true) => {
      if (
        node?.type === "Literal" &&
        typeof node.value === "string" &&
        COLOR.test(node.value) &&
        !node.value.includes("var(") &&
        (paints || !NUMBER_SIGN.test(node.value))
      ) {
        report({
          message: `${node.value} is a hardcoded color. Use a color token: a class, currentColor or a CSS variable.`,
          node,
        });
      }
    };
    return {
      ...sites,
      Program(program: Node) {
        exempted = importsFrom(program, exempt);
      },
      JSXAttribute(node: Node) {
        sites["JSXAttribute"]?.(node);
        const name = attributeName(node);

        if (
          exempted ||
          name === null ||
          isClassAttribute(node) ||
          REFERENCE_ATTRIBUTES.has(name) ||
          textAttributes.includes(name) ||
          isMasked(node)
        ) {
          return;
        }
        const value = valueNode(node);
        reportColor(expressionOf(node), COLOR_ATTRIBUTES.has(name));
        const style = value?.expression;
        if (name === "style" && style?.type === "ObjectExpression") {
          for (const property of style.properties ?? []) {
            reportColor(valueNode(property));
          }
        }
      },
    };
  },
);
