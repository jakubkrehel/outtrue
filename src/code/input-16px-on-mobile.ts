import { type Node } from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  moduleConstants,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import { attributeOf, tagOf, textOf, writtenClasses } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const FIELDS = new Set(["input", "select", "textarea"]);

const TYPED = new Set([
  "date",
  "datetime-local",
  "email",
  "month",
  "number",
  "password",
  "search",
  "tel",
  "text",
  "time",
  "url",
  "week",
]);

const NAMED: Record<string, number> = { "text-sm": 14, "text-xs": 12 };

const EXACT = /^text-\[(\d*\.?\d+)(px|rem)\]$/;

const ANY_SIZE = /^text-(?:xs|sm|base|lg|\d?xl|\[\d*\.?\d+(?:px|rem)\])$/;

function pixels(utility: string) {
  const [, amount = "", unit] = EXACT.exec(utility) ?? [];
  if (unit) {
    return Number(amount) * (unit === "rem" ? 16 : 1);
  }
  return NAMED[utility];
}

export const input16pxOnMobile = ratcheted<{ functions?: string[] }>(
  { functions: { items: { type: "string" }, type: "array" } },
  (_file, { functions = CLASS_FUNCTIONS }, report): Visitor => {
    let constants = new Map<string, Node>();
    return {
      JSXOpeningElement(node: Node) {
        const tag = tagOf(node) ?? "";
        const type = attributeOf(node, "type");
        const classes = writtenClasses(node, constants, functions, true);
        if (
          !FIELDS.has(tag) ||
          !classes ||
          (tag === "input" && type && !TYPED.has(textOf(type) ?? ""))
        ) {
          return;
        }
        const sizes = classes.filter((token) =>
          ANY_SIZE.test(utilityOf(token)),
        );
        const [token, ...others] = sizes.filter(
          (candidate) => variantsOf(candidate).length === 0,
        );
        const size = token ? pixels(utilityOf(token)) : undefined;
        if (
          !token ||
          others.length > 0 ||
          size === undefined ||
          size >= 16 ||
          sizes.some((candidate) =>
            variantsOf(candidate).some((variant) =>
              /^(?:max-|pointer-)/.test(variant),
            ),
          )
        ) {
          return;
        }
        report({
          message: `${token} makes this <${tag}> ${size}px, and iOS Safari zooms the page when a focused field is under 16px. Write text-base sm:${token}, which keeps 16px on small screens.`,
          node,
        });
      },
      Program(program: Node) {
        constants = moduleConstants(program);
      },
    };
  },
);
