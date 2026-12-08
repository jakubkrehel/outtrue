import { type Node } from "../lib/ast.ts";
import { attributeOf, expressionOf, tagOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const CONTROLS = new Set(["button", "fieldset", "input", "select", "textarea"]);

export const noDoubleDisabled = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report, _project, source): Visitor => {
    const written = (attribute: Node) => {
      const held = expressionOf(attribute);
      const text = held ? source.getText(held) : "true";
      return text === '"true"' ? "true" : text;
    };
    return {
      JSXOpeningElement(node: Node) {
        const tag = tagOf(node) ?? "";
        const disabled = attributeOf(node, "disabled");
        const aria = attributeOf(node, "aria-disabled");
        if (
          !CONTROLS.has(tag) ||
          !disabled ||
          !aria ||
          written(disabled) === "false" ||
          written(disabled) !== written(aria)
        ) {
          return;
        }
        report({
          message: `disabled already tells assistive technology that the <${tag}> is off, so aria-disabled says it twice. Remove aria-disabled, or remove disabled to keep the <${tag}> focusable.`,
          node: aria,
        });
      },
    };
  },
);
