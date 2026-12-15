import { attributeName, valueNode } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, classSites } from "../lib/classes.ts";
import { list, string } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const noTemplateClassname = ratcheted(
  { compose: string("cn"), functions: list(CLASS_FUNCTIONS) },
  ({ options: { compose, functions }, report }) =>
    classSites(functions, (_strings, { attribute }) => {
      const expression = valueNode(attribute)?.expression;
      if (
        attribute &&
        expression?.type === "TemplateLiteral" &&
        (expression.expressions ?? []).length > 0
      ) {
        report({
          message: `${attributeName(attribute)} is built with a template literal. Compose classes with ${compose}().`,
          node: attribute,
        });
      }
    }),
  "classes",
);
