import {
  elementName,
  elementOf,
  lastName,
  type Node,
  stringOf,
  unwrapped,
} from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import { isControl, layoutClasses, siblingsOf } from "../lib/control-layout.ts";
import { attributeOf, describe, tagOf } from "../lib/elements.ts";
import { displayOf, isOneLineRow } from "../lib/flex.ts";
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
        const parent = node.parent?.parent;
        const holder = parent?.openingElement;
        if (!change || !holder || !tagOf(holder) || !parent) return;
        const classes = layoutClasses(node, functions);
        const row = layoutClasses(holder, functions);
        if (
          !classes ||
          !row ||
          !isOneLineRow(displayOf(holder, row), row) ||
          classes.some((token) =>
            /^(?:(?:min-|max-)?w-|size-|order-|basis-|grow|flex-(?:1|auto|none|\[)|absolute|fixed|grid|inline-grid|m[sexyrl]?-auto)/.test(
              utilityOf(token),
            ),
          ) ||
          row.some(
            (token) =>
              (variantsOf(token).length &&
                utilityOf(token).startsWith("justify-")) ||
              /^(?:flex-col|flex-row-reverse|flex-wrap|justify-(?:between|around|evenly)|grid)/.test(
                utilityOf(token),
              ),
          ) ||
          attributeOf(node, "width")
        )
          return;
        const siblings = siblingsOf(parent);
        if (!siblings) return;
        const index = siblings.indexOf(node);
        const neighbor = siblings.find((sibling, i) => {
          if (
            Math.abs(i - index) !== 1 ||
            !(isControl(sibling) || button(sibling))
          )
            return false;
          const tokens = layoutClasses(sibling, functions);
          if (
            !tokens ||
            tokens.some((token) =>
              /^(?:absolute|fixed|order-|grow|flex-1|m[sexyrl]?-auto)/.test(
                utilityOf(token),
              ),
            )
          )
            return false;
          return (
            row.includes("justify-center") ||
            (row.includes("justify-end") ? i < index : i > index)
          );
        });
        if (neighbor) {
          report({
            message: `Changing the pending label can move the adjacent ${describe(neighbor)}. Keep “${change.label}” in the layout and stack both states in the same inline-grid cell.`,
            node: change.expression,
          });
        }
      },
    };
  },
);
