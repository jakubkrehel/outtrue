import { elementName, elementOf, type Node, type Visitor } from "../lib/ast.ts";
import {
  attributeOf,
  expressionOf,
  hasSpread,
  holders,
  tagOf,
  textOf,
} from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

const TOKENS: Record<string, string> = {
  email:
    'Add autoComplete="email", or autoComplete="off" when it asks for someone else\'s address',
  password:
    'Add autoComplete="current-password" to sign in, or "new-password" to set one',
  tel: 'Add autoComplete="tel", or autoComplete="off" when it asks for someone else\'s number',
};

const UNFILLED = ["disabled", "hidden", "readOnly", "readonly"];

const FORM = /Form(?:\.Root)?$/;

function settingOf(opening: Node) {
  return (
    attributeOf(opening, "autoComplete") ?? attributeOf(opening, "autocomplete")
  );
}

function isSet(attribute: Node | undefined) {
  const held = expressionOf(attribute);
  return (
    attribute !== undefined &&
    (held === undefined || (held.type === "Literal" && Boolean(held.value)))
  );
}

function decidedByForm(opening: Node) {
  return holders(opening).some((holder) => {
    const setting = settingOf(holder);
    return (
      (tagOf(holder) === "form" || FORM.test(elementName(elementOf(holder)))) &&
      setting !== undefined &&
      textOf(setting)?.toLowerCase() !== "on"
    );
  });
}

export const inputAutocomplete = ratcheted({}, ({ report }): Visitor => ({
  JSXOpeningElement(node: Node) {
    const type = textOf(attributeOf(node, "type")) ?? "";
    const fix = Object.hasOwn(TOKENS, type) ? TOKENS[type] : undefined;
    if (
      tagOf(node) !== "input" ||
      !fix ||
      hasSpread(node) ||
      settingOf(node) ||
      UNFILLED.some((name) => isSet(attributeOf(node, name))) ||
      decidedByForm(node)
    ) {
      return;
    }
    report({
      message: `<input type="${type}"> has no autoComplete, so the browser and password managers can't fill it. ${fix}.`,
      node,
    });
  },
}));
