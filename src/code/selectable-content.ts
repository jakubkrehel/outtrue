import { attributeName, lastName, type Node, openingOf } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf } from "../lib/classes.ts";
import {
  attributeOf,
  certainClasses,
  describe,
  hasText,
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

function restored(element: Node, functions: string[]): boolean {
  return (element.children ?? []).some((child) => {
    const opening = openingOf(child);
    if (!opening) return false;
    const tokens = certainClasses(opening, functions);
    return (
      !tokens ||
      tokens.some((token) => /^select-(?:all|text)$/.test(utilityOf(token))) ||
      styleSets(opening, USER_SELECT) ||
      restored(child, functions)
    );
  });
}

export const selectableContent = markupRule(
  { functions: list(CLASS_FUNCTIONS) },
  ({ options: { functions }, report }) => ({
    JSXOpeningElement(node) {
      const tag = tagOf(node);
      const element = node.parent;
      if (!element || !tag || isMerged(node)) return;
      const tokens = certainClasses(node, functions);
      if (
        !tokens?.includes("select-none") ||
        !hasText(element) ||
        tokens.some((token) =>
          /^(?:select-(?!none)|cursor-(?:grab|grabbing|move)|touch-none|hidden|invisible|sr-only)/.test(
            utilityOf(token),
          ),
        )
      )
        return;
      const text = writtenText(element) ?? "";
      // Code pills and generated rows can be part of a diagram.
      if (tag === "code" && tokens.includes("rounded-full")) return;
      if (
        tag === "pre" &&
        !text &&
        element.children?.some(
          (child) => lastName(child.expression?.callee) === "map",
        )
      )
        return;
      if (
        !CONTENT.has(tag) &&
        !VALUE.test(text) &&
        !(tag === "p" && text.length >= 80)
      )
        return;
      if (
        styleSets(node, USER_SELECT) ||
        [node, ...holders(node)].some(interactive) ||
        restored(element, functions)
      )
        return;
      report({
        message: `select-none on ${describe(node)} prevents copying its text. Remove select-none or use select-text inside a nonselectable area.`,
        node,
      });
    },
  }),
);
