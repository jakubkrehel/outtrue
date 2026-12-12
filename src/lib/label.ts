import { cookedOf, type Node, stringOf } from "./ast.ts";
import { utilityOf, variantsOf } from "./classes.ts";
import {
  attributeOf,
  expressionOf,
  hasSpread,
  hostTag,
  styleSets,
  writtenClasses,
} from "./elements.ts";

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

export const EDGE = "\u0000";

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

export function altersOwnText(opening: Node, functions: string[]) {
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

export function textWithin(parent: Node, functions: string[]): string | null {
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
