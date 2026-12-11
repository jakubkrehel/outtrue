import {
  cookedOf,
  elementName,
  elementOf,
  type Node,
  stringOf,
  type Visitor,
} from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import {
  attributeOf,
  describe,
  expressionOf,
  hasSpread,
  hostTag,
  styleSets,
  textOf,
  writtenClasses,
} from "../lib/elements.ts";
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

const PHRASING = new Set([
  "abbr",
  "b",
  "bdi",
  "bdo",
  "cite",
  "code",
  "data",
  "del",
  "dfn",
  "div",
  "em",
  "i",
  "ins",
  "kbd",
  "mark",
  "p",
  "s",
  "samp",
  "small",
  "span",
  "strong",
  "sub",
  "sup",
  "time",
  "u",
  "var",
]);

const OPAQUE = [
  "alt",
  "aria-label",
  "aria-labelledby",
  "hidden",
  "role",
  "title",
];

const HIDING = new Set([
  "collapse",
  "hidden",
  "invisible",
  "opacity-0",
  "sr-only",
]);

const CASES = new Set(["lowercase", "uppercase"]);

const TEXT_STYLES = new Set([
  "clip",
  "clipPath",
  "display",
  "opacity",
  "textTransform",
  "visibility",
]);

const CASE_STYLES = new Set(["textTransform"]);

const EDGE = "\u0000";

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

function ariaHidden(opening: Node) {
  const attribute = attributeOf(opening, "aria-hidden");
  if (!attribute) {
    return false;
  }
  const held = expressionOf(attribute);
  const value = held ? held.type === "Literal" && String(held.value) : "true";
  return value === "true" || (value === "false" ? false : null);
}

function addsText(token: string) {
  const utility = utilityOf(token);
  return (
    variantsOf(token).some((variant) => /^(?:after|before)$/.test(variant)) &&
    utility.startsWith("content-") &&
    !/^content-(?:none|\[(['"])\1\])$/.test(utility)
  );
}

function changesText(token: string) {
  return addsText(token) || CASES.has(utilityOf(token));
}

function hidesInside(token: string) {
  return (
    HIDING.has(utilityOf(token)) &&
    variantsOf(token).some((variant) => /^\*{1,2}$|&/.test(variant))
  );
}

function altersText(opening: Node, functions: string[]) {
  const classes = writtenClasses(opening, functions);
  return (
    classes === null ||
    classes.some(
      (token) => HIDING.has(utilityOf(token)) || changesText(token),
    ) ||
    styleSets(opening, TEXT_STYLES)
  );
}

function altersOwnText(opening: Node, functions: string[]) {
  const classes = writtenClasses(opening, functions);
  return (
    classes === null ||
    classes.some((token) => hidesInside(token) || changesText(token)) ||
    styleSets(opening, CASE_STYLES)
  );
}

// JSX drops whitespace that touches a line break, so a word on its own line runs into the element beside it.
function rendered(text: string) {
  const lines = text.split(/\r\n|\n|\r/);
  const last = Math.max(
    0,
    lines.findLastIndex((line) => /[^ \t]/.test(line)),
  );
  return lines
    .map((line, index) => {
      let kept = line.replaceAll("\t", " ");
      if (index > 0) {
        kept = kept.replace(/^ +/, "");
      }
      if (index < lines.length - 1) {
        kept = kept.replace(/ +$/, "");
      }
      return kept && index !== last ? `${kept} ` : kept;
    })
    .join("");
}

function expressionText(held: Node | undefined) {
  if (held?.type === "JSXEmptyExpression") {
    return "";
  }
  if (held?.type === "TemplateLiteral" && held.expressions?.length === 0) {
    const [quasi] = held.quasis ?? [];
    return (quasi && cookedOf(quasi)) ?? null;
  }
  return held?.type === "Literal" ? stringOf(held) : null;
}

function elementText(element: Node, functions: string[]) {
  const opening = element.openingElement;
  const hidden = opening ? ariaHidden(opening) : null;
  if (!opening || hidden === null) {
    return null;
  }
  if (hidden) {
    return "";
  }
  const tag = hostTag(opening);
  if (tag === "br") {
    return " ";
  }
  if (
    !tag ||
    !PHRASING.has(tag) ||
    hasSpread(opening) ||
    OPAQUE.some((name) => attributeOf(opening, name)) ||
    altersText(opening, functions)
  ) {
    return null;
  }
  const inner = textWithin(element, functions);
  return inner === null ? null : `${EDGE}${inner}${EDGE}`;
}

function textWithin(parent: Node, functions: string[]): string | null {
  let text = "";
  for (const child of parent.children ?? []) {
    let part: string | null = null;
    if (child.type === "JSXText") {
      part = rendered(stringOf(child) ?? "");
    } else if (child.type === "JSXExpressionContainer") {
      part = expressionText(child.expression);
    } else if (child.type === "JSXFragment") {
      part = textWithin(child, functions);
    } else if (child.type === "JSXElement") {
      part = elementText(child, functions);
    }
    if (part === null) {
      return null;
    }
    text += part;
  }
  return text;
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
