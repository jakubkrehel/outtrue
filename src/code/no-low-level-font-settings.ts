import { join } from "node:path";

import { type Node, valueNode, type Visitor } from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  classSites,
  tokensOf,
  utilityOf,
  variantOf,
} from "../lib/classes.ts";
import { keyOf } from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindMajor } from "../lib/tailwind.ts";

interface Property {
  css: string;
  style: string;
  written: (wrap: (utility: string) => string, modern: boolean) => string;
}

function numeric(value: string): Property {
  return {
    css: `font-variant-numeric: ${value}`,
    style: `fontVariantNumeric: "${value}"`,
    written: (wrap) => wrap(value),
  };
}

const WRITTEN: Record<string, Property> = {
  afrc: numeric("stacked-fractions"),
  frac: numeric("diagonal-fractions"),
  lnum: numeric("lining-nums"),
  onum: numeric("oldstyle-nums"),
  ordn: numeric("ordinal"),
  pnum: numeric("proportional-nums"),
  smcp: {
    css: "font-variant-caps: small-caps",
    style: 'fontVariantCaps: "small-caps"',
    written: (wrap) => wrap("[font-variant-caps:small-caps]"),
  },
  tnum: numeric("tabular-nums"),
  wdth: {
    css: "font-stretch",
    style: 'fontStretch, such as fontStretch: "110%"',
    written: (wrap, modern) =>
      `a font-stretch class such as ${wrap(modern ? "font-stretch-[110%]" : "[font-stretch:110%]")}`,
  },
  wght: {
    css: "font-weight",
    style: "fontWeight, such as fontWeight: 650",
    written: (wrap) =>
      `a weight class such as ${wrap("font-semibold")} or ${wrap("font-[650]")}`,
  },
  zero: numeric("slashed-zero"),
};

const SETTING =
  /^(?:\[font-(?:feature|variation)-settings:|font-features-\[)(.+)\]$/;

const TAG = /["']([a-z]{4})["'](?![\s_]*(?:0|off)\b)/g;

const PROPERTIES = new Set(["fontFeatureSettings", "fontVariationSettings"]);

function advice(value: string, fix: (property: Property) => string) {
  return [...value.matchAll(TAG)].flatMap(([, tag = ""]) => {
    const property = WRITTEN[tag];
    return property
      ? [
          `"${tag}" is ${property.css}. Write ${fix(property)}, which a later font setting does not overwrite.`,
        ]
      : [];
  });
}

function wrapperOf(token: string) {
  const variant = variantOf(token);
  const rest = token.slice(variant.length);
  const before = rest.startsWith("!") ? "!" : "";
  const after = rest.endsWith("!") ? "!" : "";
  return (utility: string) => `${variant}${before}${utility}${after}`;
}

function inFontFamily(property: Node) {
  const object = property.parent;
  const [family, settings, ...rest] = object?.parent?.elements ?? [];
  return (
    object?.parent?.type === "ArrayExpression" &&
    settings === object &&
    rest.length === 0 &&
    (family?.type === "Literal" || family?.type === "ArrayExpression")
  );
}

export const noLowLevelFontSettings = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({
    file,
    isTest,
    options: { functions },
    project: { root },
    report,
  }): Visitor => {
    if (isTest) {
      return {};
    }
    let modern: boolean | undefined;
    const isModern = () =>
      (modern ??= (tailwindMajor(join(root, file)) ?? 4) >= 4);
    return {
      ...classSites(functions, (strings) => {
        for (const { node, text } of strings) {
          for (const token of tokensOf(text)) {
            const [, value = ""] = SETTING.exec(utilityOf(token)) ?? [];
            for (const message of advice(value, ({ written }) =>
              written(wrapperOf(token), isModern()),
            )) {
              report({ message, node });
            }
          }
        }
      }),
      Property(node: Node) {
        const value = valueNode(node)?.value;
        if (
          PROPERTIES.has(keyOf(node) ?? "") &&
          typeof value === "string" &&
          !inFontFamily(node)
        ) {
          for (const message of advice(value, ({ style }) => style)) {
            report({ message, node });
          }
        }
      },
    };
  },
  "classes",
);
