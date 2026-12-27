import {
  attributeName,
  markupKind,
  type Node,
  openingOf,
  stringOf,
  unwrapped,
} from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf } from "../lib/classes.ts";
import {
  attributeOf,
  certainClasses,
  describe,
  holders,
  isMerged,
  isOn,
  styleSets,
  tagOf,
  textOf,
  writtenText,
} from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { markupRule } from "../lib/template.ts";

const USER_SELECT = new Set(["userSelect", "WebkitUserSelect"]);
const VALUE = /^(?:https?:\/\/\S+|[^\s@]+@[^\s@]+\.[^\s@]+)$/i;
const CONTENT = new Set(["article", "pre", "code", "samp", "blockquote"]);

function interactive(opening: Node) {
  return (
    /^(?:button|label|a|summary|option|select)$/.test(tagOf(opening) ?? "") ||
    isOn(attributeOf(opening, "draggable")) ||
    isOn(attributeOf(opening, "drag")) ||
    isOn(attributeOf(opening, "hidden")) ||
    (isOn(attributeOf(opening, "aria-hidden")) &&
      textOf(attributeOf(opening, "aria-hidden")) !== "false") ||
    attributeOf(opening, "role") ||
    opening.attributes?.some((attr) =>
      /^on(?:Click|Drag|Mouse|Pointer|Touch|Pan)/i.test(
        attributeName(attr) ?? "",
      ),
    )
  );
}

function ignoresSelection(opening: Node, tokens: string[]) {
  return (
    interactive(opening) ||
    isMerged(opening) ||
    styleSets(opening, USER_SELECT) ||
    (tagOf(opening) === "code" && tokens.includes("rounded-full")) ||
    tokens.some((token) =>
      /^(?:select-(?!none)|cursor-(?:grab|grabbing|move)|touch-none|hidden|invisible|sr-only)/.test(
        utilityOf(token),
      ),
    )
  );
}

// Only a descendant that restores selection can exempt its own text.
// A selectable code sample does not make the paragraph beside it copyable.
function blockedText(
  child: Node | undefined,
  functions: string[],
  code: boolean,
): boolean {
  const node = unwrapped(child);
  if (!node) return false;
  const kind = markupKind(node);
  if (kind === "expression")
    return blockedText(node.expression, functions, code);
  if (kind === "text" || kind === "literal") {
    return typeof node.value === "number" || !!stringOf(node)?.trim();
  }
  if (node.type === "ConditionalExpression") {
    if (node.test?.type === "Literal")
      return blockedText(
        node.test.value ? node.consequent : node.alternate,
        functions,
        code,
      );
    return (
      blockedText(node.consequent, functions, code) ||
      blockedText(node.alternate, functions, code)
    );
  }
  if (node.type === "LogicalExpression" && node.operator === "&&") {
    if (node.left?.type === "Literal" && !node.left.value) return false;
    return blockedText(node.right, functions, code);
  }
  if (node.type === "Identifier" || node.type === "MemberExpression") {
    return code && node.name !== "undefined";
  }
  if (node.type === "JSXFragment") {
    return (node.children ?? []).some((part) =>
      blockedText(part, functions, code),
    );
  }
  const opening = openingOf(node);
  const tag = opening && tagOf(opening);
  if (!opening || !tag) return false;
  const tokens = certainClasses(opening, functions);
  if (!tokens || ignoresSelection(opening, tokens)) return false;
  const sample = code || tag === "pre" || tag === "code" || tag === "samp";
  return (node.children ?? []).some((part) =>
    blockedText(part, functions, sample),
  );
}

export const selectableContent = markupRule(
  { functions: list(CLASS_FUNCTIONS) },
  ({ options: { functions }, report }) => ({
    JSXOpeningElement(node) {
      const tag = tagOf(node);
      const element = node.parent;
      if (!element || !tag) return;
      const tokens = certainClasses(node, functions);
      if (!tokens?.includes("select-none")) return;
      const text = writtenText(element) ?? "";
      if (
        !CONTENT.has(tag) &&
        !VALUE.test(text) &&
        !(tag === "p" && text.length >= 80)
      )
        return;
      if (
        holders(node).some(interactive) ||
        !blockedText(element, functions, false)
      )
        return;
      report({
        message: `select-none on ${describe(node)} prevents copying its text. Remove select-none or use select-text inside a nonselectable area.`,
        node,
      });
    },
  }),
);
