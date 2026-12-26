import { join } from "node:path";

import { type Visitor } from "../lib/ast.ts";
import {
  classSites,
  COLOR_ROOTS,
  paletteScales,
  tokensOf,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import { folders, list } from "../lib/options.ts";
import { isUnder } from "../lib/paths.ts";
import { tailwindVersion } from "../lib/tailwind.ts";
import { markupRule } from "../lib/template.ts";
import { COLOR_FUNCTIONS } from "../lib/values.ts";

const COLOR_UTILITY = new RegExp(`^(${COLOR_ROOTS})-(.+)$`);

const ARBITRARY_COLOR = new RegExp(
  String.raw`^\[(?:color:|#|(?:${COLOR_FUNCTIONS}|color)\()`,
);

const SIDE = "left|right|top|bottom|center";

const NOT_A_COLOR = new RegExp(
  `^(?:${[
    String.raw`\d[\d./%]*`,
    String.raw`\(.+\)`,
    "[2-9]?x[sl]|sm|md|lg|base|px",
    "none|hidden|inner|inset|auto|clone|slice",
    "[xytrblse]|b[se]",
    String.raw`[xy]-(?:\d.*|px|reverse)`,
    "offset-.+",
    "(?:spacing|opacity)-.+",
    `${SIDE}|(?:${SIDE})-(?:${SIDE})`,
    "justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip",
    "solid|dashed|dotted|double|wavy|collapse|separate|from-font",
    "shadow-(?:none|[2-9]?x[sl]|sm|md|lg)",
    "cover|contain|fixed|local|scroll|no-repeat|repeat(?:-.+)?",
    "(?:clip|origin|blend|size|position)-.+",
    "(?:linear|radial|conic|gradient)(?:-.+)?",
  ].join("|")})$`,
);

const SIDED = /^(?:[xytrblse]|b[se])-(.+)$/;

const SHADOW = /^(?:(?:inset|drop|text)-)?shadow$/;

function isColor(
  root: string,
  value: string,
  sizes: string[],
  namedColor: RegExp,
) {
  if (value.startsWith("[")) {
    return ARBITRARY_COLOR.test(value);
  }
  const plain = value.replace(/\/[^/]+$/, "");
  const unsided = SIDED.exec(plain)?.[1] ?? plain;
  if (
    NOT_A_COLOR.test(plain) ||
    sizes.includes(plain) ||
    sizes.includes(unsided)
  ) {
    return false;
  }
  return !SHADOW.test(root) || plain !== value || namedColor.test(plain);
}

export const noThemeOverrides = markupRule(
  {
    functions: list(),
    primitives: folders("design-system"),
    sizes: list(["hairline", "thin", "thick"]),
    variants: list(["dark"]),
  },
  ({
    file,
    options: { functions, primitives, sizes, variants },
    project,
    report,
  }): Visitor => {
    if (isUnder(file, primitives)) {
      return {};
    }
    const palette = paletteScales(tailwindVersion(join(project.root, file)));
    const namedColor = new RegExp(
      `^(?:(?:${palette.join("|")})-\\d{2,3}|black|white|transparent|current|inherit)$`,
    );
    return classSites(functions, (strings) => {
      for (const { node, text } of strings) {
        for (const token of tokensOf(text)) {
          const theme = variantsOf(token).find((variant) =>
            variants.includes(variant),
          );
          const [, root = "", value] =
            COLOR_UTILITY.exec(utilityOf(token)) ?? [];
          if (theme && value && isColor(root, value, sizes, namedColor)) {
            report({
              message: `${token} sets a color for the ${theme} theme at the call site. Use a token that changes with the theme, or add one.`,
              node,
            });
          }
        }
      }
    });
  },
);
