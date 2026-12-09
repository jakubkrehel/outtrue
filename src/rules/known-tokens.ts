import {
  CLASS_FUNCTIONS,
  classSites,
  COLOR_ROOTS,
  PALETTE,
  tokensOf,
  utilityOf,
} from "../lib/classes.ts";
import { boolean, list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { themed } from "../lib/theme.ts";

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

const THEME_COLOR = /--color-([a-z][a-z-]*?)-(\d{1,4})\s*:/g;

const scalesOf = themed((sheets, defaults: boolean) => {
  const scales = new Map<string, Set<string>>();
  if (defaults && sheets.length > 0) {
    for (const scale of PALETTE) {
      scales.set(scale, new Set(DEFAULT_STEPS));
    }
  }
  for (const css of sheets) {
    for (const [, scale = "", step = ""] of css.matchAll(THEME_COLOR)) {
      scales.set(scale, (scales.get(scale) ?? new Set()).add(step));
    }
  }
  return scales;
});

export const knownTokens = ratcheted(
  { defaults: boolean(true), functions: list(CLASS_FUNCTIONS), theme: list() },
  ({ options: { defaults, functions, theme }, project, report }) => {
    const scales = scalesOf(project, theme, defaults);
    if (scales.size === 0) {
      return {};
    }
    const token = new RegExp(
      `^(?:${COLOR_ROOTS})-(${[...scales.keys()].join("|")})-(\\d{1,4})(?:/.+)?$`,
    );
    return classSites(functions, (strings) => {
      for (const { node, text } of strings) {
        for (const written of tokensOf(text)) {
          const [, scale = "", step = ""] =
            token.exec(utilityOf(written)) ?? [];
          const steps = scales.get(scale);
          if (steps && !steps.has(step)) {
            const listed = [...steps]
              .toSorted((a, b) => Number(a) - Number(b))
              .join(", ");
            report({
              message: `${written} names a step the theme does not define, so it renders nothing. ${scale} has ${listed}.`,
              node,
            });
          }
        }
      }
    });
  },
);
