import {
  elementName,
  elementOf,
  FUNCTIONS,
  lastName,
  nameOf,
  type Node,
  some,
  unwrapped,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { constantOf } from "../lib/bindings.ts";
import { literalText } from "../lib/motion-targets.ts";
import { attributeOf, expressionOf, isOn } from "../lib/elements.ts";
import { isMotionMember } from "../lib/motion.ts";
import { ratcheted } from "../lib/ratchet.ts";

const LOOPS = new Set(["flatMap", "map"]);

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

function choices(value: Node | null | undefined): Node[] {
  const node = unwrapped(value);
  if (!node || isOff(node)) {
    return [];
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

function fixedOf(id: Node) {
  const seen = new Set<Node>();
  let node = unwrapped(id);
  while (node?.type === "Identifier" && !seen.has(node)) {
    seen.add(node);
    node = unwrapped(constantOf(node));
  }
  return literalText(node) ?? null;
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
        if (!isMotionMember(node)) return;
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
