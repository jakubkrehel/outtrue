import {
  elementName,
  elementOf,
  type Node,
  rootOf,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { propBinding } from "../lib/bindings.ts";
import {
  attributeOf,
  describe,
  expressionOf,
  hasSpread,
  MOTION,
} from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

function branchesOf(node: Node | undefined): (Node | undefined)[] {
  if (node?.type === "ConditionalExpression") {
    return [...branchesOf(node.consequent), ...branchesOf(node.alternate)];
  }
  if (node?.type === "LogicalExpression" && node.operator === "&&") {
    return branchesOf(node.right);
  }
  return [node];
}

// React never passes key inside props, so a spread of the component's own
// props can't supply one.
function spreadsKey(opening: Node) {
  return (opening.attributes ?? []).some(
    (attribute) =>
      attribute.type === "JSXSpreadAttribute" &&
      propBinding(attribute.argument) !== "props",
  );
}

function presenceKey(opening: Node) {
  if (spreadsKey(opening)) {
    return null;
  }
  const held = expressionOf(attributeOf(opening, "key"));
  if (!held) {
    return "";
  }
  return held.type === "Literal" &&
    (typeof held.value === "string" || typeof held.value === "number")
    ? String(held.value)
    : null;
}

function isPresence(opening: Node | undefined): opening is Node {
  return (
    opening !== undefined &&
    elementName(elementOf(opening)) === "AnimatePresence"
  );
}

function isMotion(opening: Node) {
  const element = elementOf(opening);
  return (
    element?.type === "JSXMemberExpression" &&
    MOTION.includes(rootOf(element) ?? "")
  );
}

export const keyedPresenceChildren = ratcheted(
  {},
  ({ report, source }): Visitor => {
    let presences = 0;
    const stuck: Node[] = [];
    return {
      ConditionalExpression(node: Node) {
        const presence = node.parent?.parent?.openingElement;
        if (
          node.parent?.type !== "JSXExpressionContainer" ||
          !isPresence(presence)
        ) {
          return;
        }
        const keyed = new Map<string, Node[]>();
        for (const branch of branchesOf(node)) {
          const opening =
            branch?.type === "JSXElement" ? branch.openingElement : undefined;
          const key = opening ? presenceKey(opening) : null;
          if (opening && key !== null) {
            keyed.set(key, [...(keyed.get(key) ?? []), opening]);
          }
        }
        for (const openings of keyed.values()) {
          const others = openings.length > 2 ? "branches" : "branch";
          for (const opening of openings.length > 1 ? openings : []) {
            const written = valueNode(attributeOf(opening, "key"));
            report({
              message: written
                ? `${describe(opening)} has key=${source.getText(written)} like another branch of a ternary in <AnimatePresence>, so AnimatePresence sees one child that never leaves and skips the exit. Give each branch its own key.`
                : `${describe(opening)} is one branch of a ternary in <AnimatePresence> and has no key, so AnimatePresence sees one child that never leaves and skips the exit. Add a key that differs from the other ${others}.`,
              node: opening,
            });
          }
        }
      },
      JSXElement(node: Node) {
        const presence = node.openingElement;
        if (!isPresence(presence)) {
          return;
        }
        presences++;
        if (hasSpread(presence) || attributeOf(presence, "propagate")) {
          return;
        }
        for (const child of node.children ?? []) {
          const opening =
            child.type === "JSXElement" ? child.openingElement : undefined;
          if (
            opening &&
            isMotion(opening) &&
            attributeOf(opening, "exit") &&
            presenceKey(opening) !== null
          ) {
            stuck.push(opening);
          }
        }
      },
      "Program:exit"() {
        // Another <AnimatePresence> in the file can take this one's place in the tree, and a child with another key there runs the exit.
        for (const opening of presences > 1 ? [] : stuck) {
          const written = valueNode(attributeOf(opening, "key"));
          const keyed = written ? ` key=${source.getText(written)}` : "";
          report({
            message: `${describe(opening)} always renders inside <AnimatePresence>, so it never leaves and its exit never runs. Put the condition that removes it inside <AnimatePresence>, as in {visible && <${elementName(elementOf(opening))}${keyed}>}, or give it a key that changes with what it shows.`,
            node: opening,
          });
        }
      },
    };
  },
);
