import {
  CLASS_FUNCTIONS,
  classSites,
  tokenFix,
  tokensOf,
  variantOf,
} from "../lib/classes.ts";
import { ratcheted } from "../lib/ratchet.ts";

const SCREEN_HEIGHT = /^((?:min-|max-)?h)-screen$/;

const ARBITRARY_Z = /^z-\[-?\d+\]$/;

interface Checks {
  dvh: boolean;
  square: boolean;
  zIndex: boolean;
}

interface Shorthand {
  edits?: Record<string, string>;
  message: string;
}
function shorthands(text: string, checks: Checks) {
  const found: Shorthand[] = [];
  const widths = new Map<string, { token: string; variant: string }>();
  const heights = new Map<string, string>();
  for (const token of tokensOf(text)) {
    const variant = variantOf(token);
    const utility = token.slice(variant.length);
    const screen = SCREEN_HEIGHT.exec(utility);
    if (screen && checks.dvh) {
      found.push({
        message: `${token} ignores mobile browser chrome. Use ${variant}${screen[1]}-dvh.`,
      });
    }
    if (checks.zIndex && ARBITRARY_Z.test(utility)) {
      found.push({
        message: `${token} is an arbitrary z-index. Use a step on the z scale, such as ${variant}z-10.`,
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
    if (height && value !== "screen") {
      found.push({
        edits: { [height]: "", [token]: `${variant}size-${value}` },
        message: `${variant}w-${value} ${variant}h-${value} is a square. Use ${variant}size-${value}.`,
      });
    }
  }
  return found;
}

export const preferShorthand = ratcheted<{
  dvh?: boolean;
  functions?: string[];
  square?: boolean;
  zIndex?: boolean;
}>(
  {
    dvh: { type: "boolean" },
    functions: { items: { type: "string" }, type: "array" },
    square: { type: "boolean" },
    zIndex: { type: "boolean" },
  },
  (
    _file,
    { dvh = true, functions = CLASS_FUNCTIONS, square = true, zIndex = true },
    report,
  ) =>
    classSites(functions, (strings) => {
      for (const string of strings) {
        for (const { edits, message } of shorthands(string.text, {
          dvh,
          square,
          zIndex,
        })) {
          report({
            fix: edits ? tokenFix(string, edits) : undefined,
            message,
            node: string.node,
          });
        }
      }
    }),
);
