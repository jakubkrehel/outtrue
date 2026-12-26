import { CONTENT_ROLES, isAriaHidden } from "../lib/accessibility.ts";
import {
  attributeName,
  elementOf,
  nameOf,
  type Node,
  stringOf,
  type Visitor,
} from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf } from "../lib/classes.ts";
import {
  attributeOf,
  childElements,
  describe,
  expressionOf,
  hasSpread,
  holders,
  isMerged,
  isOn,
  styleSets,
  textOf,
  writtenText,
  hostTag,
} from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { visibleTokens } from "../lib/visible-tokens.ts";

const CONTENT_TAGS = new Set([
  "a",
  "button",
  "caption",
  "figcaption",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "label",
  "legend",
  "option",
  "summary",
  "td",
  "th",
]);

const CONTENT_COMPONENT =
  /(?:Button|Caption|Cell|Checkbox|Close|Head|Heading|Item|Label|Legend|Link|Option|Radio|Summary|Switch|Tab|Title|Toggle|Trigger)$/;

const GRAPHICS = new Set(["canvas", "img", "picture", "svg"]);

const ICON = /^Icon|Icon$/;

const SCROLLS = /^overflow(?:-[xy])?-(?:auto|scroll)$/;

const PRESSED = /^on(?:Click|MouseDown|MouseUp|PointerDown|PointerUp)$/;

const OVERFLOW = new Set([
  "overflow",
  "overflowBlock",
  "overflowInline",
  "overflowX",
  "overflowY",
]);

function componentName(opening: Node) {
  const element = elementOf(opening);
  return (
    (element?.type === "JSXMemberExpression"
      ? nameOf(element.property)
      : nameOf(element)) ?? ""
  );
}

function namesFromContent(opening: Node) {
  const role = attributeOf(opening, "role");
  if (role) {
    const written = textOf(role);
    return (
      written === null ||
      CONTENT_ROLES.has(written.trim().split(/\s+/)[0] ?? "")
    );
  }
  const tag = hostTag(opening);
  return tag === null
    ? CONTENT_COMPONENT.test(componentName(opening))
    : CONTENT_TAGS.has(tag);
}

function mayTakeFocus(opening: Node, functions: string[]) {
  const editable =
    attributeOf(opening, "contentEditable") ??
    attributeOf(opening, "contenteditable");
  return (
    attributeOf(opening, "tabIndex") !== undefined ||
    attributeOf(opening, "tabindex") !== undefined ||
    (isOn(editable) && textOf(editable) !== "false") ||
    attributeOf(opening, "classList") !== undefined ||
    visibleTokens(opening, functions).some((token) =>
      SCROLLS.test(utilityOf(token)),
    ) ||
    styleSets(opening, OVERFLOW)
  );
}

function isBlank(attribute: Node) {
  const held = expressionOf(attribute);
  return (
    held === undefined ||
    (held.type === "Literal" && (stringOf(held) ?? "").trim() === "") ||
    (held.type === "Identifier" && nameOf(held) === "undefined")
  );
}

function contentOf(element: Node): "graphic" | "other" | "text" {
  const text = writtenText(element);
  if (text !== null) {
    return /[\p{L}\p{N}]/u.test(text) ? "text" : "graphic";
  }
  const children = childElements(element);
  return children?.every((child) => isGraphic(child)) ? "graphic" : "other";
}

function isGraphic(child: Node): boolean {
  const opening = child.openingElement;
  if (!opening) {
    return false;
  }
  const tag = hostTag(opening);
  if (tag === null) {
    return ICON.test(componentName(opening));
  }
  return GRAPHICS.has(tag) || contentOf(child) === "graphic";
}

export const ariaLabelNeedsRole = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ report, options: { functions } }): Visitor => ({
    JSXOpeningElement(node: Node) {
      const tag = hostTag(node);
      const labels = ["aria-label", "aria-labelledby"].flatMap((name) => {
        const attribute = attributeOf(node, name);
        return attribute && !isBlank(attribute) ? [{ attribute, name }] : [];
      });
      if (
        (tag !== "div" && tag !== "span") ||
        labels.length === 0 ||
        hasSpread(node) ||
        attributeOf(node, "role") ||
        isMerged(node) ||
        isAriaHidden(node) ||
        mayTakeFocus(node, functions) ||
        holders(node).some(namesFromContent)
      ) {
        return;
      }
      const written = describe(node);
      const element = node.parent;
      const text = element ? writtenText(element) : null;
      const content = element ? contentOf(element) : "other";
      const pressed = (node.attributes ?? []).some((attribute) =>
        PRESSED.test(attributeName(attribute) ?? ""),
      );
      const fix = pressed
        ? "It handles clicks, so use a <button>, which takes the label as its name."
        : content === "graphic"
          ? 'It holds no text, so add role="img".'
          : 'Add a role such as role="group", or use an element that has one.';
      for (const { attribute, name } of labels) {
        report({
          message:
            content === "text" && !pressed
              ? `${name} on a ${written} with no role is not announced, so a screen reader reads its text "${text}" instead. Put the label in the text, wrapping words only a screen reader needs in sr-only, and remove ${name}.`
              : `${name} on a ${written} with no role is not announced, since a generic element takes no name. ${fix}`,
          node: attribute,
        });
      }
    },
  }),
);
