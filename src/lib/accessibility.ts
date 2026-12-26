import { type Node } from "./ast.ts";
import { attributeOf, expressionOf, isOn, textOf } from "./elements.ts";

export const CONTENT_ROLES = new Set([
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

export function isAriaHidden(opening: Node) {
  const hidden = attributeOf(opening, "aria-hidden");
  return isOn(hidden) && textOf(hidden) !== "false";
}

export function isDisabledLiterally(opening: Node) {
  const disabled = attributeOf(opening, "disabled");
  const held = expressionOf(disabled);
  return (
    disabled !== undefined &&
    (!held ||
      (held.type === "Literal" && held.value !== false && held.value !== null))
  );
}
