import { elementName, elementOf, type Node, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS } from "../lib/classes.ts";
import { attributeOf, describe, hostTag, textOf } from "../lib/elements.ts";
import { altersOwnText, EDGE, textWithin } from "../lib/label.ts";
import { list, string } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const NAMED_BY_TEXT = new Set([
  "a",
  "button",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "option",
  "summary",
  "td",
  "th",
]);

const TEXT_ROLES = new Set([
  "button",
  "cell",
  "checkbox",
  "columnheader",
  "gridcell",
  "heading",
  "link",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
  "radio",
  "row",
  "rowheader",
  "switch",
  "tab",
  "tooltip",
  "treeitem",
]);

function isNamedByText(opening: Node, components: RegExp) {
  const role = attributeOf(opening, "role");
  if (role) {
    const [first = ""] = (textOf(role) ?? "").trim().split(/\s+/);
    return TEXT_ROLES.has(first);
  }
  const tag = hostTag(opening);
  return tag
    ? NAMED_BY_TEXT.has(tag)
    : components.test(elementName(elementOf(opening)));
}

const spaced = (text: string) => text.replaceAll(/\s+/g, " ").trim();

function isSame(label: string, text: string) {
  return (
    label === text ||
    (label.toLowerCase() === text.toLowerCase() &&
      !/\p{Lu}{2}/u.test(`${label} ${text}`))
  );
}

// Whether a space separates two elements depends on their CSS display, so the text has to match both ways.
function repeats(label: string, text: string | null) {
  if (text === null) {
    return false;
  }
  const name = spaced(label);
  const joined = spaced(text.replaceAll(EDGE, ""));
  const apart = spaced(text.replaceAll(EDGE, " "));
  return (
    /\p{L}{2}/u.test(joined) && isSame(name, joined) && isSame(name, apart)
  );
}

export const noRedundantAriaLabel = ratcheted(
  {
    components: string("(?:Button|Link|Tab|Toggle|Trigger|Item|Option)$"),
    functions: list(CLASS_FUNCTIONS),
  },
  ({ options: { components, functions }, report }): Visitor => {
    const named = new RegExp(components);
    return {
      JSXElement(node: Node) {
        const opening = node.openingElement;
        const attribute = opening && attributeOf(opening, "aria-label");
        const label = textOf(attribute);
        if (
          !opening ||
          !attribute ||
          label === null ||
          attributeOf(opening, "aria-labelledby") ||
          !isNamedByText(opening, named) ||
          altersOwnText(opening, functions) ||
          !repeats(label, textWithin(node, functions))
        ) {
          return;
        }
        report({
          message: `aria-label="${label}" repeats the text this ${describe(opening)} already shows, so it can only drift out of sync with that text, and translation tools handle it inconsistently. Remove aria-label.`,
          node: attribute,
        });
      },
    };
  },
);
