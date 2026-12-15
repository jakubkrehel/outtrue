import {
  elementName,
  elementOf,
  type Node,
  openingOf,
  markupKind,
  type Visitor,
} from "../lib/ast.ts";
import {
  attributeOf,
  hasSpread,
  holders,
  hostTag,
  isMerged,
  isNamed,
  isOn,
  textOf,
} from "../lib/elements.ts";
import { markupRule } from "../lib/template.ts";

const ROLES = new Set(["graphics-document", "graphics-symbol", "image", "img"]);

const ALT_TEXT = new Set(["area", "img", "input", "object"]);

function isHidden(opening: Node) {
  const hidden = attributeOf(opening, "aria-hidden");
  return (
    (isOn(hidden) && textOf(hidden) !== "false") ||
    isOn(attributeOf(opening, "hidden")) ||
    elementName(elementOf(opening)).includes("AccessibleIcon")
  );
}

function mayHoldTitle(child: Node | undefined): boolean {
  if (!child || markupKind(child) === "text") return false;
  const opening = openingOf(child);
  if (opening) {
    const tag = hostTag(opening);
    return (
      tag === "title" ||
      tag === "slot" ||
      (tag === null && /^[A-Z]|\./.test(elementName(elementOf(opening))))
    );
  }
  switch (child.type) {
    case "JSXEmptyExpression":
    case "Literal":
    case "TemplateLiteral":
      return false;
    case "JSXFragment": {
      return (child.children ?? []).some(mayHoldTitle);
    }
    case "JSXExpressionContainer": {
      return mayHoldTitle(child.expression);
    }
    case "LogicalExpression": {
      return (
        (child.operator !== "&&" && mayHoldTitle(child.left)) ||
        mayHoldTitle(child.right)
      );
    }
    case "ConditionalExpression": {
      return mayHoldTitle(child.consequent) || mayHoldTitle(child.alternate);
    }
    default: {
      return true;
    }
  }
}

export const imageNeedsName = markupRule({}, ({ report }): Visitor => ({
  JSXOpeningElement(node: Node) {
    const tag = hostTag(node);
    const role = attributeOf(node, "role");
    const written = textOf(role);
    const first = written?.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
    if (
      !tag ||
      !role ||
      written === null ||
      !ROLES.has(first) ||
      ALT_TEXT.has(tag) ||
      hasSpread(node) ||
      isNamed(node) ||
      isMerged(node) ||
      (node.parent?.children ?? []).some(mayHoldTitle) ||
      [node, ...holders(node)].some(isHidden)
    ) {
      return;
    }
    report({
      message: `<${elementName(elementOf(node))} role="${written}"> has no name, so a screen reader announces an image without saying what it shows. Add aria-label naming what it shows, or replace role="${written}" with aria-hidden="true" when the text beside it says the same.`,
      node: role,
    });
  },
}));
