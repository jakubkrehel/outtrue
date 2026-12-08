import { type Node, valueNode } from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  classSites,
  tokensOf,
  utilityOf,
} from "../lib/classes.ts";
import { keyOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const WRITTEN: Record<string, string> = {
  afrc: "font-variant-numeric: stacked-fractions. Write stacked-fractions",
  frac: "font-variant-numeric: diagonal-fractions. Write diagonal-fractions",
  lnum: "font-variant-numeric: lining-nums. Write lining-nums",
  onum: "font-variant-numeric: oldstyle-nums. Write oldstyle-nums",
  ordn: "font-variant-numeric: ordinal. Write ordinal",
  pnum: "font-variant-numeric: proportional-nums. Write proportional-nums",
  smcp: "font-variant-caps: small-caps. Write [font-variant-caps:small-caps]",
  tnum: "font-variant-numeric: tabular-nums. Write tabular-nums",
  wdth: "font-stretch. Write a font-stretch class such as font-stretch-[110%]",
  wght: "font-weight. Write a weight class such as font-semibold or font-[650]",
  zero: "font-variant-numeric: slashed-zero. Write slashed-zero",
};

const SETTING =
  /^(?:\[font-(?:feature|variation)-settings:|font-features-\[)(.+)\]$/;

const TAG = /["']([a-z]{4})["'](?![\s_]*(?:0|off)\b)/g;

const PROPERTIES = new Set(["fontFeatureSettings", "fontVariationSettings"]);

function advice(value: string) {
  return [...value.matchAll(TAG)].flatMap(([, tag = ""]) => {
    const written = WRITTEN[tag];
    return written
      ? [
          `"${tag}" is ${written}, which a later font setting does not overwrite.`,
        ]
      : [];
  });
}

export const noLowLevelFontSettings = ratcheted<{ functions?: string[] }>(
  { functions: { items: { type: "string" }, type: "array" } },
  (_file, { functions = CLASS_FUNCTIONS }, report): Visitor => ({
    ...classSites(functions, (strings) => {
      for (const { node, text } of strings) {
        for (const token of tokensOf(text)) {
          const [, value = ""] = SETTING.exec(utilityOf(token)) ?? [];
          for (const message of advice(value)) {
            report({ message, node });
          }
        }
      }
    }),
    Property(node: Node) {
      const value = valueNode(node)?.value;
      if (PROPERTIES.has(keyOf(node) ?? "") && typeof value === "string") {
        for (const message of advice(value)) {
          report({ message, node });
        }
      }
    },
  }),
);
