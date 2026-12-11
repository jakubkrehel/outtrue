import {
  cookedOf,
  elementName,
  elementOf,
  FUNCTIONS,
  lastName,
  nameOf,
  type Node,
  some,
  stringOf,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { isShadowed } from "../lib/bindings.ts";
import { constantsOf } from "../lib/classes.ts";
import { attributeOf, expressionOf, isOn } from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

const LOOPS = new Set(["flatMap", "map"]);

const WRAPPERS = new Set([
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
]);

function isOff(node: Node | null | undefined) {
  return (
    (node?.type === "Literal" &&
      (node.value === false || node.value === null)) ||
    (node?.type === "Identifier" && nameOf(node) === "undefined")
  );
}

function canBeOff(node: Node | null | undefined): boolean {
  if (node?.type === "ConditionalExpression") {
    return canBeOff(node.consequent) || canBeOff(node.alternate);
  }
  if (node?.type === "LogicalExpression") {
    return node.operator === "&&" || canBeOff(node.right);
  }
  return isOff(node);
}

function isSwitched(node: Node | null | undefined) {
  return (
    (node?.type === "ConditionalExpression" ||
      node?.type === "LogicalExpression") &&
    canBeOff(node)
  );
}

function choices(node: Node | null | undefined): Node[] {
  if (!node || isOff(node)) {
    return [];
  }
  if (WRAPPERS.has(node.type)) {
    return choices(node.expression);
  }
  if (node.type === "ConditionalExpression") {
    return [...choices(node.consequent), ...choices(node.alternate)];
  }
  if (node.type === "LogicalExpression") {
    return node.operator === "&&"
      ? choices(node.right)
      : [...choices(node.left), ...choices(node.right)];
  }
  return [node];
}

function fixedOf(id: Node, seen = new Set<Node>()): string | null {
  if (seen.has(id)) {
    return null;
  }
  seen.add(id);
  if (WRAPPERS.has(id.type) && id.expression) {
    return fixedOf(id.expression, seen);
  }
  if (id.type === "Literal") {
    return stringOf(id);
  }
  if (id.type === "TemplateLiteral" && !id.expressions?.length) {
    const [quasi] = id.quasis ?? [];
    const cooked = quasi ? cookedOf(quasi) : undefined;
    return typeof cooked === "string" ? cooked : null;
  }
  const constant =
    id.type === "Identifier" && !isShadowed(id)
      ? constantsOf(id).get(nameOf(id) ?? "")
      : undefined;
  return constant ? fixedOf(constant, seen) : null;
}

function namesOf(pattern: Node | null | undefined): string[] {
  switch (pattern?.type) {
    case "Identifier": {
      return [nameOf(pattern) ?? ""];
    }
    case "AssignmentPattern": {
      return namesOf(pattern.left);
    }
    case "RestElement": {
      return namesOf(pattern.argument);
    }
    case "ArrayPattern": {
      return (pattern.elements ?? []).flatMap(namesOf);
    }
    case "ObjectPattern": {
      return (pattern.properties ?? []).flatMap((property) =>
        namesOf(property.type === "Property" ? valueNode(property) : property),
      );
    }
    default: {
      return [];
    }
  }
}

function mentions(node: Node, names: ReadonlySet<string>) {
  return some(
    node,
    (held) => held.type === "Identifier" && names.has(nameOf(held) ?? ""),
  );
}

function itemNames(opening: Node) {
  const names = new Set<string>();
  let inside = false;
  for (let current = opening.parent; current; current = current.parent) {
    const call = current.parent;
    if (
      FUNCTIONS.has(current.type) &&
      call?.type === "CallExpression" &&
      call.callee?.type === "MemberExpression" &&
      LOOPS.has(lastName(call.callee) ?? "")
    ) {
      inside = true;
      for (const name of (current.params ?? []).flatMap(namesOf)) {
        names.add(name);
      }
    }
  }
  return inside ? names : null;
}

export const noLayoutIdEnterExit = ratcheted(
  {},
  ({ report, source }): Visitor => {
    const candidates: { ids: Node[]; node: Node }[] = [];
    const written = new Map<string, number>();
    const keyOf = (id: Node) => {
      const fixed = fixedOf(id);
      return fixed === null
        ? `{${source.getText(id).replaceAll(/\s+/g, "")}}`
        : JSON.stringify(fixed);
    };
    return {
      JSXOpeningElement(node: Node) {
        const ids = choices(expressionOf(attributeOf(node, "layoutId")));
        for (const key of new Set(ids.map(keyOf))) {
          written.set(key, (written.get(key) ?? 0) + 1);
        }
        if (
          ids.length > 0 &&
          !["initial", "exit"].some((name) =>
            isSwitched(expressionOf(attributeOf(node, name))),
          )
        ) {
          candidates.push({ ids, node });
        }
      },
      "Program:exit"() {
        for (const { ids, node } of candidates) {
          const items = itemNames(node);
          if (
            !ids.some(
              (id) =>
                fixedOf(id) !== null ||
                (written.get(keyOf(id)) ?? 0) > 1 ||
                (items !== null && !mentions(id, items)),
            )
          ) {
            continue;
          }
          for (const name of ["initial", "exit"]) {
            const attribute = attributeOf(node, name);
            if (attribute && isOn(attribute)) {
              report({
                message: `<${elementName(elementOf(node))}> has layoutId and ${name}. A shared element animates from the one it replaces, and ${name} runs over that animation. Remove ${name}.`,
                node: attribute,
              });
            }
          }
        }
      },
    };
  },
);
