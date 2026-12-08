import { type Node } from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  moduleConstants,
  variantsOf,
} from "../lib/classes.ts";
import { attributeOf, tagOf, textOf, writtenClasses } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const REPLACED = new Set(["img", "input", "select", "textarea"]);

const TEXT_INPUTS = new Set([
  "email",
  "number",
  "password",
  "search",
  "tel",
  "text",
  "url",
]);

const PSEUDO = new Set(["after", "before"]);

const STATES = new Set(["disabled", "enabled"]);

export const noDeadVariants = ratcheted<{ functions?: string[] }>(
  { functions: { items: { type: "string" }, type: "array" } },
  (_file, { functions = CLASS_FUNCTIONS }, report): Visitor => {
    let constants = new Map<string, Node>();
    return {
      JSXOpeningElement(node: Node) {
        const tag = tagOf(node) ?? "";
        const type = attributeOf(node, "type");
        const replaced =
          REPLACED.has(tag) &&
          (tag !== "input" || !type || TEXT_INPUTS.has(textOf(type) ?? ""));
        if (!replaced && tag !== "a") {
          return;
        }
        for (const token of writtenClasses(node, constants, functions) ?? []) {
          const variants = variantsOf(token);
          const pseudo = variants.find((variant) => PSEUDO.has(variant));
          const state = variants.find((variant) => STATES.has(variant));
          if (replaced && pseudo) {
            report({
              message: `${token} does nothing on <${tag}>, which is a replaced element and has no ::${pseudo}. Put it on an element that wraps the <${tag}>.`,
              node,
            });
          } else if (tag === "a" && state) {
            report({
              message: `${token} never applies, since <a> has no disabled state and :${state} does not match it. ${state === "disabled" ? "Write aria-disabled: and set aria-disabled on the link" : "Remove enabled:"}.`,
              node,
            });
          }
        }
      },
      Program(program: Node) {
        constants = moduleConstants(program);
      },
    };
  },
);
