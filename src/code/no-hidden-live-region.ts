import { type Node, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS } from "../lib/classes.ts";
import {
  attributeOf,
  certainClasses,
  expressionOf,
  hasSpread,
  styleSets,
  tagOf,
  textOf,
} from "../lib/elements.ts";
import { revealsHidden } from "../lib/flex.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const LIVE = new Set(["assertive", "polite"]);

const ROLES = new Set(["alert", "log", "status"]);

const SHOWING = new Set(["display", "visibility"]);

export const noHiddenLiveRegion = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ options: { functions }, report }): Visitor => ({
    JSXOpeningElement(node: Node) {
      const politeness = attributeOf(node, "aria-live");
      const live = textOf(politeness);
      const role = textOf(attributeOf(node, "role")) ?? "";
      const isLive = politeness
        ? live !== null && LIVE.has(live)
        : ROLES.has(role);
      if (
        !tagOf(node) ||
        hasSpread(node) ||
        !isLive ||
        styleSets(node, SHOWING)
      ) {
        return;
      }
      const region = politeness ? `aria-live="${live}"` : `role="${role}"`;
      const attribute = attributeOf(node, "hidden");
      const value = expressionOf(attribute);
      const held =
        attribute !== undefined &&
        (value === undefined ||
          (value.type === "Literal" && value.value === true));
      const classes = certainClasses(node, functions) ?? [];
      const hidden = held
        ? "hidden"
        : classes.find((token) => token === "hidden" || token === "invisible");
      const shown = hidden && revealsHidden(classes, hidden, held);
      if (!hidden || shown) {
        return;
      }
      report({
        message: held
          ? `The hidden attribute takes this ${region} region out of the accessibility tree, so its updates are never announced. Remove it and add the sr-only class to hide the region from sight only.`
          : `${hidden} takes this ${region} region out of the accessibility tree, so its updates are never announced. Replace ${hidden} with sr-only to hide it from sight only.`,
        node,
      });
    },
  }),
  "elements",
);
