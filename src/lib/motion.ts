import { elementOf, nameOf, type Node, programOf, unwrapped } from "./ast.ts";
import { bindingOf, constantOf } from "./bindings.ts";
import { MOTION } from "./elements.ts";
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
