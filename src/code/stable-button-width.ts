import {
  elementName,
  elementOf,
  lastName,
  type Node,
  stringOf,
  unwrapped,
} from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf } from "../lib/classes.ts";
import { controlLayout, isControl } from "../lib/control-layout.ts";
import { attributeOf, describe, tagOf } from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const BUSY =
  /^(?:is)?(?:pending|busy|loading|saving|sending|submitting|updating|processing|deleting|uploading)$/i;

function label(branch: Node | undefined) {
  const opening = branch?.openingElement;
  if (
    opening &&
    /^(?:Spinner|Loader|Loader2|LoadingSpinner|SpinnerIcon)$/.test(
      elementName(elementOf(opening)),
    )
  )
    return "";
  return stringOf(branch)?.trim() ?? null;
}

function swap(button: Node) {
  const content = button.parent?.children?.filter(
    (child) => child.type !== "JSXText" || stringOf(child)?.trim(),
  );
  const expression = unwrapped(content?.[0]?.expression);
  if (content?.length !== 1 || expression?.type !== "ConditionalExpression")
    return null;
  const test = unwrapped(expression.test);
  const flag =
    test?.type === "UnaryExpression" && test.operator === "!"
      ? test.argument
      : test;
  if (!BUSY.test(lastName(flag) ?? "")) return null;
  const first = label(expression.consequent);
  const second = label(expression.alternate);
  if (first === null || second === null || first.length === second.length)
    return null;
  return { expression, label: first.length > second.length ? first : second };
}

export const stableButtonWidth = ratcheted(
  { functions: list(CLASS_FUNCTIONS), buttons: list([]) },
  ({ options: { functions, buttons }, report }) => {
    const button = (opening: Node) =>
      tagOf(opening) === "button" ||
      buttons.includes(elementName(elementOf(opening)));
    return {
      JSXOpeningElement(node) {
        if (!button(node)) return;
        const change = swap(node);
        const holder = node.parent?.parent?.openingElement;
        if (!change || !holder || attributeOf(node, "width")) return;
        const layout = controlLayout(holder, functions, { button });
        if (layout?.axis !== "x") return;
        const { children, justify } = layout;
        const index = children.findIndex((child) => child.node === node);
        const current = children[index];
        if (
          !current ||
          current.classes.some((token) =>
            /^(?:(?:min-|max-)?w-|size-|basis-|flex-none|grid|inline-grid)/.test(
              utilityOf(token),
            ),
          )
        )
          return;
        const neighbor = children.find(
          ({ node: sibling }, i) =>
            Math.abs(i - index) === 1 &&
            (isControl(sibling) || button(sibling)) &&
            (justify === "center" ||
              (justify === "end" ? i < index : i > index)),
        );
        if (neighbor) {
          report({
            message: `Changing the pending label can move the adjacent ${describe(neighbor.node)}. Keep “${change.label}” in the layout and stack both states in the same inline-grid cell.`,
            node: change.expression,
          });
        }
      },
    };
  },
);
