import { attributeName, valueNode } from "../lib/ast.ts";
import { classSites } from "../lib/classes.ts";
import { list, string } from "../lib/options.ts";
import { markupRule } from "../lib/template.ts";

export const noTemplateClassname = markupRule(
  { compose: string("cn"), functions: list() },
  ({ options: { compose, functions }, report }) =>
    classSites(functions, (_strings, { attributes }) => {
      for (const attribute of attributes) {
        const expression = valueNode(attribute)?.expression;
        if (
          expression?.type === "TemplateLiteral" &&
          (expression.expressions ?? []).length > 0
        ) {
          report({
            message: `${attributeName(attribute)} is built with a template literal. Compose classes with ${compose}().`,
            node: attribute,
          });
        }
      }
    }),
);
