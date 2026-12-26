import { isPropsMember, nameOf, type Node, type Visitor } from "../lib/ast.ts";
import { folders, list } from "../lib/options.ts";
import { isUnder } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

function openKinds(node: Node | undefined): string[] {
  switch (node?.type) {
    case "TSStringKeyword": {
      return ["string"];
    }
    case "TSNumberKeyword": {
      return ["number"];
    }
    case "TSUnionType": {
      return (node.types ?? []).flatMap(openKinds);
    }
    case "TSIntersectionType": {
      const operands = (node.types ?? [])
        .filter(
          (type) =>
            !(
              type.type === "TSTypeLiteral" &&
              "members" in type &&
              Array.isArray(type.members) &&
              type.members.length === 0
            ),
        )
        .map(openKinds);
      return (operands[0] ?? []).filter((kind) =>
        operands.every((kinds) => kinds.includes(kind)),
      );
    }
    case "TSParenthesizedType": {
      return openKinds(node.typeAnnotation);
    }
    default: {
      return [];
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
        const kinds = openKinds(node.typeAnnotation?.typeAnnotation);
        // A type that takes a number is a measurement, such as a size in pixels, not a set of names.
        if (
          name &&
          props.includes(name) &&
          isPropsMember(node) &&
          kinds.includes("string") &&
          !kinds.includes("number")
        ) {
          report({
            message: `${name} accepts any string, so nothing says which values exist. List the allowed values as a union, such as ${name === "size" ? '"sm" | "md" | "lg"' : '"primary" | "secondary"'}.`,
            node,
          });
        }
      },
    };
  },
);
