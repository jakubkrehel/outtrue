import { attributeName, elementOf, type Node, rootOf } from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  classSites,
  tokensOf,
  utilityOf,
} from "../lib/classes.ts";
import { expressionOf, keyOf } from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

const LAYOUT =
  /^(?:width|height|top|right|bottom|left|inline-size|block-size|(?:inset|margin|padding|min|max)(?:-.+)?)$/;

const LAYOUT_KEY =
  /^(?:width|height|top|right|bottom|left|inset|(?:margin|padding|min|max)[A-Z]?\w*)$/;

const TARGETS = new Set([
  "animate",
  "exit",
  "initial",
  "whileDrag",
  "whileFocus",
  "whileHover",
  "whileInView",
  "whileTap",
]);

const MEASURED: Record<string, RegExp> = {
  height: /^(?:h|max-h|min-h)-(?:\(--|\[(?:var\()?--)/,
  width: /^(?:w|max-w|min-w)-(?:\(--|\[(?:var\()?--)/,
};

function listOf(utility: string, root: string) {
  return utility.startsWith(`${root}-[`) && utility.endsWith("]")
    ? utility.slice(root.length + 2, -1).split(",")
    : [];
}

const FIX =
  "Animate transform, opacity, filter or clip-path, or use a layout animation.";

export const noLayoutAnimation = ratcheted<{
  elements?: string[];
  functions?: string[];
  motion?: boolean;
}>(
  {
    elements: { items: { type: "string" }, type: "array" },
    functions: { items: { type: "string" }, type: "array" },
    motion: { type: "boolean" },
  },
  (
    _file,
    { elements = ["motion", "m"], functions = CLASS_FUNCTIONS, motion = false },
    report,
  ) => {
    const sites = classSites(functions, (strings) => {
      const utilities = strings.flatMap(({ text }) =>
        tokensOf(text).map(utilityOf),
      );
      const measured = (property: string) =>
        utilities.some((utility) => MEASURED[property]?.test(utility));
      for (const { node, text } of strings) {
        for (const token of tokensOf(text)) {
          const utility = utilityOf(token);
          const moved = listOf(utility, "transition").filter(
            (property) => LAYOUT.test(property) && !measured(property),
          );
          const promoted = listOf(utility, "will-change").filter((property) =>
            LAYOUT.test(property),
          );
          if (moved.length > 0) {
            report({
              message: `${token} transitions ${moved.join(", ")}, which runs layout on every frame. ${FIX}`,
              node,
            });
          }
          if (promoted.length > 0) {
            report({
              message: `${token} promotes ${promoted.join(", ")}, which the compositor cannot animate. will-change takes transform, opacity, filter or clip-path.`,
              node,
            });
          }
        }
      }
    });
    return {
      ...sites,
      JSXAttribute(node: Node) {
        sites["JSXAttribute"]?.(node);
        const name = attributeName(node) ?? "";
        const target = expressionOf(node);
        const owner = node.parent ? rootOf(elementOf(node.parent)) : null;
        if (
          !motion ||
          !TARGETS.has(name) ||
          !elements.includes(owner ?? "") ||
          target?.type !== "ObjectExpression"
        ) {
          return;
        }
        for (const property of target.properties ?? []) {
          const key = keyOf(property);
          if (key && LAYOUT_KEY.test(key)) {
            report({
              message: `${name} animates ${key}, which runs layout on every frame. ${FIX}`,
              node: property,
            });
          }
        }
      },
    };
  },
);
