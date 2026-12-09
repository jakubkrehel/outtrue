import { isPropsMember, nameOf, type Node, type Visitor } from "../lib/ast.ts";
import { folders, list } from "../lib/options.ts";
import { isUnder } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

function isOpenType(node: Node | undefined): boolean {
  switch (node?.type) {
    case "TSStringKeyword":
    case "TSNumberKeyword": {
      return true;
    }
    case "TSUnionType":
    case "TSIntersectionType": {
      return (node.types ?? []).some(isOpenType);
    }
    case "TSParenthesizedType": {
      return isOpenType(node.typeAnnotation);
    }
    default: {
      return false;
    }
  }
}

export const closedVariants = ratcheted(
  { primitives: folders("design-system"), props: list(["variant", "size"]) },
  ({ file, options: { primitives, props }, report }): Visitor => {
    if (!isUnder(file, primitives)) {
      return {};
    }
    return {
      TSPropertySignature(node: Node) {
        const name = nameOf(node.key);
        if (
          name &&
          props.includes(name) &&
          isPropsMember(node) &&
          isOpenType(node.typeAnnotation?.typeAnnotation)
        ) {
          report({
            message: `${name} accepts any string or number, so nothing says which values exist. List the allowed values as a union, such as "primary" | "secondary".`,
            node,
          });
        }
      },
    };
  },
);
