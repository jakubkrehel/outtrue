import { type Node, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS } from "../lib/classes.ts";
import {
  attributeOf,
  certainClasses,
  isOn,
  tagOf,
  textOf,
} from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const LIVE = new Set(["assertive", "polite"]);

const ROLES = new Set(["alert", "log", "status"]);

export const noHiddenLiveRegion = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ options: { functions }, report }): Visitor => ({
    JSXOpeningElement(node: Node) {
      const live = textOf(attributeOf(node, "aria-live")) ?? "";
      const role = textOf(attributeOf(node, "role")) ?? "";
      const region = LIVE.has(live) ? `aria-live="${live}"` : `role="${role}"`;
      if (!tagOf(node) || !(LIVE.has(live) || ROLES.has(role))) {
        return;
      }
      const attribute = attributeOf(node, "hidden");
      const held = attribute && isOn(attribute) && !attribute.value;
      const classes = certainClasses(node, functions) ?? [];
      const hidden = held
        ? "hidden"
        : classes.find((token) => token === "hidden" || token === "invisible");
      if (hidden) {
        report({
          message: `${hidden} takes this ${region} region out of the accessibility tree, so its updates are never announced. Write sr-only to hide it from sight only.`,
          node,
        });
      }
    },
  }),
);
