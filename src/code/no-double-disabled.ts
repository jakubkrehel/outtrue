import { elementName, elementOf, type Node, type Visitor } from "../lib/ast.ts";
import { attributeOf, expressionOf, hostTag } from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

const CONTROLS = new Set(["button", "fieldset", "input", "select", "textarea"]);

const ON = new Set(["true", '"true"']);

const OFF = new Set(["false", '"false"', "null", "undefined"]);

export const noDoubleDisabled = ratcheted({}, ({ report, source }): Visitor => {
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
      OFF.has(source.getText(right))
    ) {
      return source.getText(left);
    }
    if (
      type === "ConditionalExpression" &&
      test &&
      consequent &&
      alternate &&
      ON.has(source.getText(consequent)) &&
      OFF.has(source.getText(alternate))
    ) {
      return source.getText(test);
    }
    const text = source.getText(held);
    return ON.has(text) ? "true" : text;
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
      const attributes = node.attributes ?? [];
      const spread = attributes.findLastIndex(
        (item) => item.type === "JSXSpreadAttribute",
      );
      if (
        spread > attributes.indexOf(disabled) ||
        spread > attributes.indexOf(aria)
      ) {
        return;
      }
      const state = written(disabled);
      if (OFF.has(state) || OFF.has(written(aria)) || state !== written(aria)) {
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
