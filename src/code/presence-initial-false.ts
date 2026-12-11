import {
  elementName,
  elementOf,
  type Node,
  rootOf,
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
  MOTION,
  textOf,
} from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

function isMotion(opening: Node | undefined): opening is Node {
  const element = opening && elementOf(opening);
  return (
    element?.type === "JSXMemberExpression" &&
    MOTION.includes(rootOf(element) ?? "")
  );
}

function leavesOf(node: Node | undefined): (Node | undefined)[] {
  return node?.type === "ConditionalExpression"
    ? [...leavesOf(node.consequent), ...leavesOf(node.alternate)]
    : [node];
}

function swapped(node: Node | undefined) {
  if (node?.type !== "ConditionalExpression") {
    return [];
  }
  const openings = leavesOf(node).map((leaf) =>
    leaf?.type === "JSXElement" ? leaf.openingElement : undefined,
  );
  return openings.every(
    (opening) => isMotion(opening) && attributeOf(opening, "key"),
  )
    ? (openings as Node[])
    : [];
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

function swapsOf(presence: Node, opening: Node): Node[][] {
  const content = contentOf(presence);
  const [only] = content;
  const single = content.length === 1 ? only?.openingElement : undefined;
  const key = expressionOf(single && attributeOf(single, "key"));
  if (
    isMotion(single) &&
    key &&
    key.type !== "Literal" &&
    textOf(attributeOf(opening, "mode")) === "popLayout"
  ) {
    return [[single]];
  }
  return content
    .map((child) =>
      child.type === "JSXExpressionContainer" ? swapped(child.expression) : [],
    )
    .filter((swaps) => swaps.length > 0);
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
      const swaps = swapsOf(node, opening).find((each) => {
        const entrances = new Set(each.map(entrance));
        return !entrances.has(null) && entrances.has(true);
      });
      if (!swaps) {
        return;
      }
      const written = swaps.map(
        (swap) =>
          `<${elementName(elementOf(swap))} ${source.getText(attributeOf(swap, "key"))}>`,
      );
      const listed =
        written.length > 1
          ? `${written.slice(0, -1).join(", ")} and ${written.at(-1)}`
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
