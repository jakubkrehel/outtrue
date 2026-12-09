import { isPropsMember, nameOf, type Node, type Visitor } from "../lib/ast.ts";
import { folders, list } from "../lib/options.ts";
import { isUnder } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const noBooleanVariants = ratcheted(
  {
    names: list([
      "primary",
      "secondary",
      "tertiary",
      "ghost",
      "outline",
      "outlined",
      "destructive",
      "danger",
      "small",
      "medium",
      "large",
      "compact",
      "sm",
      "md",
      "lg",
      "xl",
    ]),
    primitives: folders("design-system"),
  },
  ({ file, options: { names, primitives }, report }): Visitor => {
    if (!isUnder(file, primitives)) {
      return {};
    }
    return {
      TSPropertySignature(node: Node) {
        const name = nameOf(node.key) ?? "";
        const word = name.replace(/^(?:is|has)(?=[A-Z])/, "").toLowerCase();
        if (
          node.typeAnnotation?.typeAnnotation?.type === "TSBooleanKeyword" &&
          names.includes(word) &&
          isPropsMember(node)
        ) {
          report({
            message: `${name} is a boolean for one look, so two of them can be on at once. Make it a value of a variant or size prop.`,
            node,
          });
        }
      },
    };
  },
);
