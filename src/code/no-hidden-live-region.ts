import { type Node } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, moduleConstants } from "../lib/classes.ts";
import {
  attributeOf,
  isOn,
  tagOf,
  textOf,
  writtenClasses,
} from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const LIVE = new Set(["assertive", "polite"]);

const ROLES = new Set(["alert", "log", "status"]);

export const noHiddenLiveRegion = ratcheted<{ functions?: string[] }>(
  { functions: { items: { type: "string" }, type: "array" } },
  (_file, { functions = CLASS_FUNCTIONS }, report): Visitor => {
    let constants = new Map<string, Node>();
    return {
      JSXOpeningElement(node: Node) {
        const live = textOf(attributeOf(node, "aria-live")) ?? "";
        const role = textOf(attributeOf(node, "role")) ?? "";
        const region = LIVE.has(live)
          ? `aria-live="${live}"`
          : `role="${role}"`;
        if (!tagOf(node) || !(LIVE.has(live) || ROLES.has(role))) {
          return;
        }
        const attribute = attributeOf(node, "hidden");
        const held = attribute && isOn(attribute) && !attribute.value;
        const classes = writtenClasses(node, constants, functions, true) ?? [];
        const hidden = held
          ? "hidden"
          : classes.find(
              (token) => token === "hidden" || token === "invisible",
            );
        if (hidden) {
          report({
            message: `${hidden} takes this ${region} region out of the accessibility tree, so its updates are never announced. Write sr-only to hide it from sight only.`,
            node,
          });
        }
      },
      Program(program: Node) {
        constants = moduleConstants(program);
      },
    };
  },
);
