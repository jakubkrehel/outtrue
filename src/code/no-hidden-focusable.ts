import { join } from "node:path";

import {
  elementName,
  elementOf,
  lastName,
  type Node,
  type Visitor,
} from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import {
  attributeOf,
  certainClasses,
  describe,
  expressionOf,
  hasSpread,
  hostTag,
  isHost,
  isOn,
  MOTION,
  styleSets,
  textOf,
} from "../lib/elements.ts";
import { tabIndexOf } from "../lib/focus.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { packageVersion } from "../lib/tailwind.ts";

const FOCUSABLES = [
  "Button",
  "Checkbox",
  "Input",
  "Link",
  "RadioGroup",
  "Select",
  "SelectTrigger",
  "Slider",
  "Switch",
  "Textarea",
  "Toggle",
];

const ALWAYS_FOCUSABLE = new Set([
  "button",
  "iframe",
  "select",
  "summary",
  "textarea",
]);

const PORTALED =
  /Portal|Positioner|Popup|Backdrop|Overlay|Dialog|Modal|Drawer|Sheet|Popover|Tooltip|HoverCard|Toast|(?:Menu|Select|Combobox|Listbox)\.?(?:Content|Items|Options)$/;

const DISPLAY = new Set(["display", "visibility"]);

const DISABLEABLE = new Set(["button", "input", "select", "textarea"]);

function isEditable(opening: Node) {
  const attribute =
    attributeOf(opening, "contentEditable") ??
    attributeOf(opening, "contenteditable");
  const held = expressionOf(attribute);
  return (
    attribute !== undefined &&
    (held === undefined ||
      (held.type === "Literal" &&
        held.value !== false &&
        held.value !== "false"))
  );
}

function isFocusable(opening: Node, focusables: string[], functions: string[]) {
  const index = tabIndexOf(opening);
  if (
    hasSpread(opening) ||
    attributeOf(opening, "aria-hidden") ||
    isOn(attributeOf(opening, "disabled")) ||
    index === null ||
    (index !== undefined && index < 0) ||
    isUnrendered(opening, functions)
  ) {
    return false;
  }
  const tag = hostTag(opening);
  if (tag === null) {
    return (
      focusables.includes(elementName(elementOf(opening))) &&
      textOf(attributeOf(opening, "type")) !== "hidden"
    );
  }
  if (index !== undefined || ALWAYS_FOCUSABLE.has(tag) || isEditable(opening)) {
    return true;
  }
  switch (tag) {
    case "a": {
      return attributeOf(opening, "href") !== undefined;
    }
    case "input": {
      const type = attributeOf(opening, "type");
      return type === undefined || !["hidden", null].includes(textOf(type));
    }
    case "audio":
    case "video": {
      return isOn(attributeOf(opening, "controls"));
    }
    default: {
      return false;
    }
  }
}

function isHiding(opening: Node) {
  const attribute = attributeOf(opening, "aria-hidden");
  const held = expressionOf(attribute);
  return (
    attribute !== undefined &&
    isHost(opening, MOTION) &&
    (held === undefined ||
      (held.type === "Literal" &&
        (held.value === true || held.value === "true")))
  );
}

function isUnrendered(opening: Node, functions: string[]) {
  return (
    isOn(attributeOf(opening, "inert")) ||
    isOn(attributeOf(opening, "hidden")) ||
    styleSets(opening, DISPLAY) ||
    (hostTag(opening) === "dialog" && !isOn(attributeOf(opening, "open"))) ||
    (certainClasses(opening, functions) ?? []).some(
      (token) =>
        variantsOf(token).length === 0 &&
        (utilityOf(token) === "hidden" || utilityOf(token) === "invisible"),
    )
  );
}

function isOut(opening: Node, functions: string[], disableable: boolean) {
  const tag = hostTag(opening);
  return (
    isUnrendered(opening, functions) ||
    (tag === null && PORTALED.test(elementName(elementOf(opening)))) ||
    (disableable &&
      tag === "fieldset" &&
      isOn(attributeOf(opening, "disabled")))
  );
}

function hiderOf(opening: Node, functions: string[]) {
  const tag = hostTag(opening);
  const disableable = tag === null || DISABLEABLE.has(tag);
  let hider: Node | undefined;
  for (
    let current = opening.parent?.parent;
    current;
    current = current.parent
  ) {
    if (
      current.type === "JSXAttribute" ||
      (current.type === "CallExpression" &&
        lastName(current.callee) === "createPortal")
    ) {
      return undefined;
    }
    const element = current.openingElement;
    if (current.type !== "JSXElement" || !element) {
      continue;
    }
    if (isOut(element, functions, disableable)) {
      return undefined;
    }
    if (!hider && isHiding(element)) {
      if (hasSpread(element)) {
        return undefined;
      }
      hider = element;
    }
  }
  return hider;
}

export const noHiddenFocusable = ratcheted(
  { focusables: list(FOCUSABLES), functions: list(CLASS_FUNCTIONS) },
  ({
    file,
    options: { focusables, functions },
    project: { root },
    report,
  }): Visitor => {
    const reported = new Set<Node>();
    let inert: string | undefined;
    return {
      JSXOpeningElement(node: Node) {
        if (!isFocusable(node, focusables, functions)) {
          return;
        }
        const hider = hiderOf(node, functions);
        const attribute = hider && attributeOf(hider, "aria-hidden");
        if (!hider || !attribute || reported.has(hider)) {
          return;
        }
        reported.add(hider);
        const holder = describe(hider);
        inert ??=
          (packageVersion(join(root, file), "react")?.[0] ?? 19) < 19
            ? 'inert=""'
            : "inert";
        report({
          message: `aria-hidden on this ${holder} hides the ${describe(node)} inside it from screen readers, but Tab still reaches it, so a keyboard user lands on a control that announces nothing. Add ${inert} to the ${holder}, or remove aria-hidden.`,
          node: attribute,
        });
      },
    };
  },
);
