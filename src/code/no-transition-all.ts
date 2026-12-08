import {
  CLASS_FUNCTIONS,
  classSites,
  tokensOf,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import { ratcheted } from "../lib/ratchet.ts";

const SIZE = /^(?:\d|\[\d|px$|xs$|sm$|base$|md$|lg$|\d?xl$)/;

const GROUPS: [string, RegExp, boolean][] = [
  ["transition-transform", /^(?:scale|rotate|translate|skew)(?:-|$)/, false],
  ["transition-opacity", /^opacity-/, false],
  [
    "transition-shadow",
    /^(?:shadow|inset-shadow|ring|inset-ring)(?:-|$)/,
    false,
  ],
  [
    "transition-colors",
    /^(?:bg|text|border|outline|fill|stroke|decoration|from|via|to)-(.+)$/,
    true,
  ],
];

function changed(tokens: string[]) {
  const classes = new Set<string>();
  for (const token of tokens) {
    if (variantsOf(token).length === 0) {
      continue;
    }
    const utility = utilityOf(token);
    for (const [name, pattern, colored] of GROUPS) {
      const [matched, value = ""] = pattern.exec(utility) ?? [];
      if (matched !== undefined && !(colored && SIZE.test(value))) {
        classes.add(name);
      }
    }
  }
  return [...classes];
}

export const noTransitionAll = ratcheted<{ functions?: string[] }>(
  { functions: { items: { type: "string" }, type: "array" } },
  (_file, { functions = CLASS_FUNCTIONS }, report) =>
    classSites(functions, (strings) => {
      const tokens = strings.flatMap(({ text }) => tokensOf(text));
      const [first, ...rest] = changed(tokens);
      let advice =
        "Name what changes: transition-colors, transition-opacity, transition-transform, or a list such as transition-[opacity,scale].";
      if (first && rest.length === 0) {
        advice = `Only ${first.replace("transition-", "")} changes here, so write ${first}.`;
      } else if (first) {
        advice =
          "Write transition, which covers colors, opacity, shadow and transform.";
      }
      for (const { node, text } of strings) {
        for (const token of tokensOf(text)) {
          if (utilityOf(token) === "transition-all") {
            report({
              message: `${token} transitions every property, so a layout property that changes by accident animates too. ${advice}`,
              node,
            });
          }
        }
      }
    }),
);
