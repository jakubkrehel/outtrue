import {
  elementName,
  elementOf,
  stringOf,
  type Node,
  type Visitor,
} from "../lib/ast.ts";
import {
  attributeOf,
  expressionOf,
  hasSpreadAfter,
  hostTag,
} from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

const CONTROLS = new Set(["button", "fieldset", "input", "select", "textarea"]);

const OFF = new Set(["false", "null", "undefined"]);

export const noDoubleDisabled = ratcheted({}, ({ report, source }): Visitor => {
  const normalized = (node: Node) => {
    const value = stringOf(node);
    return value === "true" || value === "false" ? value : source.getText(node);
  };
  const written = (attribute: Node) => {
    const held = expressionOf(attribute);
    if (!held) {
      return "true";
    }
    const { alternate, consequent, left, operator, right, test, type } = held;
    if (
      type === "LogicalExpression" &&
      operator === "||" &&
      left &&
      right &&
      OFF.has(normalized(right))
    ) {
      return normalized(left);
    }
    if (
      type === "ConditionalExpression" &&
      test &&
      consequent &&
      alternate &&
      normalized(consequent) === "true" &&
      OFF.has(normalized(alternate))
    ) {
      return source.getText(test);
    }
    return normalized(held);
  };
  return {
    JSXOpeningElement(node: Node) {
      const element = elementOf(node);
      const tag = hostTag(node) ?? "";
      const disabled = attributeOf(node, "disabled");
      const aria = attributeOf(node, "aria-disabled");
      if (!CONTROLS.has(tag) || !disabled || !aria) {
        return;
      }
      if (hasSpreadAfter(disabled) || hasSpreadAfter(aria)) {
        return;
      }
      const state = written(disabled);
      if (OFF.has(state) || state !== written(aria)) {
        return;
      }
      const name = elementName(element);
      const focusable =
        tag === "fieldset"
          ? ""
          : `, or, to keep the <${name}> focusable, remove disabled and block its pointer, keyboard and form behavior in code`;
      report({
        message: `disabled already tells assistive technology the <${name}> is unavailable, so aria-disabled repeats it. Remove aria-disabled${focusable}.`,
        node: aria,
      });
    },
  };
});
