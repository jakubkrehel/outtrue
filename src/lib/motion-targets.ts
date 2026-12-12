import {
  cookedOf,
  nameOf,
  type Node,
  statementsOf,
  stringOf,
  unwrapped,
  valueNode,
} from "./ast.ts";
import { constantOf } from "./bindings.ts";
import { keyOf } from "./elements.ts";

export function literalText(node: Node | undefined) {
  if (node?.type === "Literal") {
    return stringOf(node) ?? undefined;
  }
  const [quasi, ...rest] = node?.quasis ?? [];
  return node?.type === "TemplateLiteral" && quasi && rest.length === 0
    ? (cookedOf(quasi) ?? undefined)
    : undefined;
}

export function variantNamed(
  variants: Node | undefined,
  label: string,
  open = new Set<Node>(),
): (Node | null)[] {
  if (!variants) {
    return [null];
  }
  const variant = variants.properties?.find(
    (property) => keyOf(property) === label,
  );
  return variant ? motionTargets(valueNode(variant), undefined, open) : [];
}

// null marks a target whose properties cannot be read, distinct from no target.
export function motionTargets(
  node: Node | null | undefined,
  variants: Node | undefined,
  open = new Set<Node>(),
): (Node | null)[] {
  const held = unwrapped(node);
  if (!held || open.has(held)) {
    return [];
  }
  open.add(held);
  const each = (child: Node | null | undefined) =>
    motionTargets(child, variants, open);
  const label = literalText(held);
  if (label !== undefined) {
    return variantNamed(variants, label, open);
  }
  switch (held.type) {
    case "ObjectExpression": {
      return [held];
    }
    case "ConditionalExpression": {
      return [...each(held.consequent), ...each(held.alternate)];
    }
    case "LogicalExpression": {
      return held.operator === "&&"
        ? each(held.right)
        : [...each(held.left), ...each(held.right)];
    }
    case "ArrayExpression": {
      return (held.elements ?? []).flatMap(each);
    }
    case "Identifier": {
      const constant = constantOf(held);
      if (constant) {
        return each(constant);
      }
      return nameOf(held) === "undefined" ? [] : [null];
    }
    case "ArrowFunctionExpression":
    case "FunctionExpression": {
      return statementsOf(held).flatMap((statement) => {
        if (statement.type === "ReturnStatement") {
          return each(statement.argument);
        }
        return statement.parent === held ? each(statement) : [];
      });
    }
    default: {
      return [null];
    }
  }
}
