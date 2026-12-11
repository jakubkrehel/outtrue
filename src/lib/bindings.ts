import {
  FUNCTIONS,
  isComponent,
  nameOf,
  type Node,
  unwrapped,
  valueNode,
} from "./ast.ts";

type Role = "nested" | "property" | "rest" | "whole";

export interface Binding {
  declarator?: Node;
  index?: number;
  init?: Node | undefined;
  kind: string;
  role?: Role;
  scope: Node;
}

function roleIn(
  pattern: Node | null | undefined,
  name: string,
  top: boolean,
): Role | null {
  switch (pattern?.type) {
    case "Identifier": {
      if (nameOf(pattern) !== name) {
        return null;
      }
      return top ? "whole" : "nested";
    }
    case "AssignmentPattern": {
      return roleIn(pattern.left, name, top);
    }
    case "RestElement": {
      return roleIn(pattern.argument, name, top);
    }
    case "ArrayPattern": {
      return (pattern.elements ?? []).some((element) =>
        roleIn(element, name, false),
      )
        ? "nested"
        : null;
    }
    case "ObjectPattern": {
      for (const property of pattern.properties ?? []) {
        if (property.type === "RestElement") {
          if (roleIn(property.argument, name, false)) {
            return top ? "rest" : "nested";
          }
          continue;
        }
        const held = valueNode(property);
        const bound =
          held?.type === "AssignmentPattern" ? held.left : (held ?? null);
        if (bound?.type === "Identifier" && nameOf(bound) === name) {
          return top ? "property" : "nested";
        }
        if (roleIn(bound, name, false)) {
          return "nested";
        }
      }
      return null;
    }
    default: {
      return null;
    }
  }
}

function declaredIn(statement: Node | undefined, name: string) {
  const declaration =
    statement?.type === "ExportNamedDeclaration" ||
    statement?.type === "ExportDefaultDeclaration"
      ? statement.declaration
      : statement;
  if (declaration?.type === "VariableDeclaration") {
    for (const declarator of declaration.declarations ?? []) {
      const role = roleIn(declarator.id, name, true);
      if (role) {
        return {
          declarator,
          init:
            declarator.id?.type === "Identifier" ? declarator.init : undefined,
          kind: declaration.kind ?? "var",
          role,
        };
      }
    }
    return null;
  }
  if (declaration?.type === "ImportDeclaration") {
    return (declaration.specifiers ?? []).some(
      ({ local }) => nameOf(local) === name,
    )
      ? { kind: "import" }
      : null;
  }
  return (declaration?.type === "FunctionDeclaration" ||
    declaration?.type === "ClassDeclaration") &&
    nameOf(declaration.id) === name
    ? { kind: "function" }
    : null;
}

function nodeList(held: unknown): Node[] {
  return Array.isArray(held) ? (held as Node[]) : [];
}

const OWN_SCOPE = new Set([
  ...FUNCTIONS,
  "ClassBody",
  "StaticBlock",
  "TSModuleDeclaration",
]);

const NESTING = [
  "alternate",
  "block",
  "body",
  "cases",
  "consequent",
  "declaration",
  "finalizer",
  "handler",
  "init",
  "left",
] as const;

function varsIn(node: Node, found: Node[]) {
  if (OWN_SCOPE.has(node.type)) {
    return;
  }
  if (node.type === "VariableDeclaration") {
    if (node.kind === "var") {
      found.push(node);
    }
    return;
  }
  for (const key of NESTING) {
    const held: unknown = (node as unknown as Record<string, unknown>)[key];
    for (const child of Array.isArray(held) ? held : [held]) {
      if (typeof child === "object" && child !== null && "type" in child) {
        varsIn(child as Node, found);
      }
    }
  }
}

const hoisted = new WeakMap<Node, Node[]>();

function hoistedIn(scope: Node, name: string) {
  let declarations = hoisted.get(scope);
  if (!declarations) {
    declarations = [];
    const body: unknown = scope.body;
    for (const child of Array.isArray(body) ? body : [body]) {
      if (typeof child === "object" && child !== null && "type" in child) {
        varsIn(child as Node, declarations);
      }
    }
    hoisted.set(scope, declarations);
  }
  for (const declaration of declarations) {
    const found = declaredIn(declaration, name);
    if (found) {
      return found;
    }
  }
  return null;
}

export function bindingOf(identifier: Node): Binding | null {
  const name = nameOf(identifier);
  if (!name) {
    return null;
  }
  let child = identifier;
  let scope = identifier.parent;
  while (scope) {
    if (FUNCTIONS.has(scope.type)) {
      const params = scope.params ?? [];
      const index = params.findIndex((param) => roleIn(param, name, true));
      const role = index >= 0 ? roleIn(params[index], name, true) : null;
      if (role) {
        return { index, kind: "param", role, scope };
      }
      const found = hoistedIn(scope, name);
      if (found) {
        return { ...found, scope };
      }
    } else if (
      scope.type === "SwitchStatement" &&
      child.type === "SwitchCase"
    ) {
      const cases = nodeList((scope as { cases?: unknown }).cases);
      for (const statement of cases.flatMap((each) =>
        nodeList(each.consequent),
      )) {
        const found = declaredIn(statement, name);
        if (found) {
          return { ...found, scope };
        }
      }
    } else if (scope.type === "CatchClause") {
      if (roleIn(scope.param, name, true)) {
        return { kind: "catch", scope };
      }
    } else if (/^For(?:In|Of)?Statement$/.test(scope.type)) {
      const found = declaredIn(scope.init ?? scope.left, name);
      if (found) {
        return { ...found, scope };
      }
    } else if (
      scope.type === "Program" ||
      scope.type === "BlockStatement" ||
      scope.type === "StaticBlock"
    ) {
      for (const statement of nodeList(scope.body)) {
        const found = declaredIn(statement, name);
        if (found) {
          return { ...found, scope };
        }
      }
      const found =
        scope.type === "BlockStatement" ? null : hoistedIn(scope, name);
      if (found) {
        return { ...found, scope };
      }
    }
    child = scope;
    scope = scope.parent;
  }
  return null;
}

function isThisProps(node: Node | undefined) {
  return (
    node?.type === "MemberExpression" &&
    node.object?.type === "ThisExpression" &&
    nameOf(node.property) === "props"
  );
}

export function propBinding(node: Node | undefined): "prop" | "props" | null {
  if (isThisProps(node)) {
    return "props";
  }
  if (node?.type === "MemberExpression") {
    return !node.computed && propBinding(node.object) === "props"
      ? "prop"
      : null;
  }
  if (node?.type !== "Identifier") {
    return null;
  }
  const binding = bindingOf(node);
  if (
    binding?.kind !== "param" ||
    binding.index !== 0 ||
    !isComponent(binding.scope)
  ) {
    return null;
  }
  if (binding.role === "whole" || binding.role === "rest") {
    return "props";
  }
  return binding.role === "property" ? "prop" : null;
}

export function constantOf(identifier: Node) {
  const binding = bindingOf(identifier);
  return binding?.kind === "const" ? binding.init : undefined;
}

export function objectOf(
  node: Node | null | undefined,
  seen = new Set<Node>(),
): Node | undefined {
  const held = unwrapped(node);
  if (held?.type === "ObjectExpression") {
    return held;
  }
  if (held?.type !== "Identifier" || seen.has(held)) {
    return undefined;
  }
  seen.add(held);
  return objectOf(constantOf(held), seen);
}

export function isShadowed(identifier: Node) {
  const binding = bindingOf(identifier);
  return binding !== null && binding.scope.type !== "Program";
}
