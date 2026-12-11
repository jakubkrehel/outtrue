import {
  elementName,
  elementOf,
  type Node,
  stringOf,
  unwrapped,
  type Visitor,
} from "../lib/ast.ts";
import { constantOf } from "../lib/bindings.ts";
import {
  attributeOf,
  describe,
  expressionOf,
  hasSpread,
  textOf,
} from "../lib/elements.ts";
import { sentence } from "../lib/messages.ts";
import { isMotionMember, presenceKey } from "../lib/motion.ts";
import { ratcheted } from "../lib/ratchet.ts";

function leavesOf(node: Node | undefined): (Node | undefined)[] {
  return node?.type === "ConditionalExpression"
    ? [...leavesOf(node.consequent), ...leavesOf(node.alternate)]
    : [node];
}

function swapped(node: Node | undefined) {
  if (node?.type !== "ConditionalExpression") {
    return [];
  }
  const openings: Node[] = [];
  const keys = new Set<string>();
  for (const leaf of leavesOf(node)) {
    const opening =
      leaf?.type === "JSXElement" ? leaf.openingElement : undefined;
    if (!isMotionMember(opening) || !attributeOf(opening, "key")) {
      return [];
    }
    const key = presenceKey(opening);
    if (key === null || keys.has(key)) {
      return [];
    }
    keys.add(key);
    openings.push(opening);
  }
  return openings;
}

function entrance(opening: Node): boolean | null {
  const attribute = attributeOf(opening, "initial");
  const held = expressionOf(attribute);
  if (!attribute) {
    return false;
  }
  const seen = held?.type === "Identifier" ? unwrapped(constantOf(held)) : held;
  if (seen?.type === "ObjectExpression") {
    return (seen.properties ?? []).length > 0;
  }
  return held?.type === "Literal" && typeof held.value === "string"
    ? true
    : null;
}

function contentOf(element: Node) {
  return (element.children ?? []).filter(
    (child) =>
      !(child.type === "JSXText" && (stringOf(child) ?? "").trim() === "") &&
      !(
        child.type === "JSXExpressionContainer" &&
        child.expression?.type === "JSXEmptyExpression"
      ),
  );
}

function swapsOf(presence: Node, opening: Node): Node[] {
  const content = contentOf(presence);
  const [only] = content;
  // initial={false} would suppress the entrance of every sibling too.
  if (content.length !== 1 || !only) {
    return [];
  }
  if (only.type === "JSXExpressionContainer") {
    return swapped(only.expression);
  }
  const single = only.openingElement;
  const key = expressionOf(single && attributeOf(single, "key"));
  if (
    isMotionMember(single) &&
    !hasSpread(single) &&
    presenceKey(single) === null &&
    key &&
    key.type !== "Literal" &&
    textOf(attributeOf(opening, "mode")) === "popLayout"
  ) {
    return [single];
  }
  return [];
}

export const presenceInitialFalse = ratcheted(
  {},
  ({ report, source }): Visitor => ({
    JSXElement(node: Node) {
      const opening = node.openingElement;
      const name = opening && elementOf(opening);
      if (
        !opening ||
        elementName(name) !== "AnimatePresence" ||
        attributeOf(opening, "initial") ||
        hasSpread(opening)
      ) {
        return;
      }
      const swaps = swapsOf(node, opening);
      const entrances = new Set(swaps.map(entrance));
      if (entrances.has(null) || !entrances.has(true)) {
        return;
      }
      const written = swaps.map(
        (swap) =>
          `<${elementName(elementOf(swap))} ${source.getText(attributeOf(swap, "key"))}>`,
      );
      const listed =
        written.length > 1
          ? sentence(written)
          : `${written.join("")} by its key`;
      const end = name?.range?.[1];
      report({
        fix:
          end === undefined
            ? undefined
            : (fixer) => fixer.replaceTextRange([end, end], " initial={false}"),
        message: `${describe(opening)} swaps ${listed} without initial={false}, so the first one animates in every time this mounts. Add initial={false} to ${describe(opening)}.`,
        node: opening,
      });
    },
  }),
);
