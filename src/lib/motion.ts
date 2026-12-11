import {
  elementOf,
  nameOf,
  type Node,
  programOf,
  stringOf,
  unwrapped,
} from "./ast.ts";
import { bindingOf, constantOf, propBinding } from "./bindings.ts";
import { attributeOf, expressionOf, MOTION } from "./elements.ts";
import { isFrom, sourceOf } from "./imports.ts";

const roots = new WeakMap<Node, Set<string>>();

function importsOf(program: Node) {
  const cached = roots.get(program);
  if (cached) {
    return cached;
  }
  const names = new Set<string>();
  for (const statement of program.body ?? []) {
    const from = sourceOf(statement) ?? "";
    if (
      statement.type !== "ImportDeclaration" ||
      !isFrom(from, ["motion", "framer-motion"])
    ) {
      continue;
    }
    for (const specifier of statement.specifiers ?? []) {
      const local = nameOf(specifier.local);
      const imported =
        specifier.type === "ImportNamespaceSpecifier"
          ? /\/(?:react-)?(?:client|m)$/.test(from)
          : MOTION.includes(nameOf(specifier.imported) ?? "");
      if (local && imported) {
        names.add(local);
      }
    }
  }
  roots.set(program, names);
  return names;
}

function importedRoot(node: Node | undefined) {
  return (
    node !== undefined &&
    importsOf(programOf(node)).has(nameOf(node) ?? "") &&
    bindingOf(node)?.kind === "import"
  );
}

// A bare m.div is conventional in snippets, but a binding from elsewhere wins.
export function isMotionMember(opening: Node | undefined): opening is Node {
  const element = opening && elementOf(opening);
  const root =
    element?.type === "JSXMemberExpression" ? element.object : undefined;
  return (
    !!root &&
    (importedRoot(root) ||
      (MOTION.includes(nameOf(root) ?? "") && !bindingOf(root)))
  );
}

export function isImportedMotion(opening: Node) {
  const element = elementOf(opening);
  if (element?.type === "JSXMemberExpression") {
    return importedRoot(element.object);
  }
  if (
    !element ||
    !/^[A-Z]/.test(nameOf(element) ?? "") ||
    !importsOf(programOf(element)).size
  ) {
    return false;
  }
  const init = unwrapped(constantOf(element));
  if (init?.type !== "CallExpression") {
    return false;
  }
  const callee = unwrapped(init.callee);
  return importedRoot(
    callee?.type === "MemberExpression" &&
      !callee.computed &&
      nameOf(callee.property) === "create"
      ? callee.object
      : callee,
  );
}

export function presenceKey(opening: Node) {
  // React omits key from a component's own props. Other spreads can supply it.
  if (
    opening.attributes?.some(
      (attribute) =>
        attribute.type === "JSXSpreadAttribute" &&
        propBinding(attribute.argument) !== "props",
    )
  ) {
    return null;
  }
  const key = attributeOf(opening, "key");
  if (!key) {
    return "";
  }
  const held = unwrapped(expressionOf(key));
  const value =
    held?.type === "Identifier" ? unwrapped(constantOf(held)) : held;
  if (value?.type !== "Literal") {
    return null;
  }
  return typeof value.value === "number"
    ? String(value.value)
    : stringOf(value);
}
