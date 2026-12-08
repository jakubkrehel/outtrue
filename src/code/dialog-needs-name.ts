import { type Node } from "../lib/ast.ts";
import { attributeOf, hasSpread, tagOf, textOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const NAMES = ["aria-label", "aria-labelledby", "title"];

export const dialogNeedsName = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => ({
    JSXOpeningElement(node: Node) {
      const tag = tagOf(node);
      const role = textOf(attributeOf(node, "role"));
      const dialog = role === "dialog" || role === "alertdialog";
      if (
        !tag ||
        !(dialog || (tag === "dialog" && !attributeOf(node, "role"))) ||
        hasSpread(node) ||
        NAMES.some((name) => attributeOf(node, name))
      ) {
        return;
      }
      const written = dialog ? `<${tag} role="${role}">` : "<dialog>";
      report({
        message: `${written} has no name, so a screen reader announces only "dialog". Add aria-labelledby with the id of its heading, or aria-label.`,
        node,
      });
    },
  }),
);
