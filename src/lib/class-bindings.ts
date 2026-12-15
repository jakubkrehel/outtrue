import {
  holderOf,
  keyOf,
  nameOf,
  type Node,
  programOf,
  stringOf,
  unwrapped,
  valueNode,
} from "./ast.ts";
import { isShadowed } from "./bindings.ts";
import {
  isTemplateAttribute,
  matchesBinding,
  scriptOf,
  scriptStatements,
} from "./template.ts";

export const CLASS_FUNCTIONS = ["cn", "cva", "clsx", "twMerge"];

const CONSTANT_TYPES = new Set([
  "ArrayExpression",
  "Literal",
  "ObjectExpression",
  "TemplateLiteral",
  "TSAsExpression",
  "TSSatisfiesExpression",
]);

interface ClassBindings {
  constants: Map<string, Node>;
  variants: Map<string, Node>;
}

const programs = new WeakMap<Node, ClassBindings>();

function bindingsOf(node: Node): ClassBindings {
  const program = scriptOf(programOf(node));
  const cached = programs.get(program);
  if (cached) return cached;
  const constants = new Map<string, Node>();
  const variants = new Map<string, Node>();
  for (const statement of scriptStatements(program)) {
    if (statement.type === "ImportDeclaration") {
      if (
        statement.importKind === "type" ||
        !/^tailwind-variants(?:\/lite)?$/.test(stringOf(statement.source) ?? "")
      )
        continue;
      for (const specifier of statement.specifiers ?? []) {
        const local = nameOf(specifier.local);
        if (
          local &&
          specifier.importKind !== "type" &&
          nameOf(specifier.imported) === "tv"
        )
          variants.set(local, specifier);
      }
      continue;
    }
    const declaration =
      statement.type === "ExportNamedDeclaration"
        ? statement.declaration
        : statement;
    if (declaration?.kind !== "const") {
      continue;
    }
    for (const { id, init } of declaration.declarations ?? []) {
      const name = nameOf(id);
      if (name && init && CONSTANT_TYPES.has(init.type)) {
        constants.set(name, init);
      }
    }
  }
  const bindings = { constants, variants };
  programs.set(program, bindings);
  return bindings;
}

export function constantsOf(node: Node) {
  return bindingsOf(node).constants;
}

export function helperOf(call: Node, functions?: string[]) {
  const id = call.callee;
  const name = nameOf(id);
  if (!id || !name) return null;
  if (!functions) {
    const specifier = bindingsOf(id).variants.get(name);
    if (specifier && !isShadowed(id) && matchesBinding(id, specifier))
      return "variants";
  }
  if (!(functions ?? CLASS_FUNCTIONS).includes(name)) return null;
  return name === "cva" || name === "tv" ? name : "strings";
}

// Keep the existing JSX convention for a helper such as className={cx(...)}.
// Deeper calls and template lookups can take arbitrary strings as keys.
export function readsJSXArguments(call: Node) {
  const expression = holderOf(call);
  const attr = expression?.parent;
  if (
    expression?.type !== "JSXExpressionContainer" ||
    attr?.type !== "JSXAttribute" ||
    isTemplateAttribute(attr)
  )
    return false;
  const name = nameOf(call.callee);
  return name !== "tv" && !bindingsOf(call).variants.has(name ?? "");
}

function selectedMember(held: Node, member: Node) {
  const { computed, property } = member;
  if (held.type === "ArrayExpression") {
    const index = property?.value;
    if (
      typeof index !== "number" ||
      held.elements?.some((item) => item?.type === "SpreadElement")
    )
      return undefined;
    return held.elements?.[index];
  }
  if (held.type !== "ObjectExpression") return undefined;
  const properties = held.properties ?? [];
  if (properties.some((item) => !keyOf(item))) return undefined;
  const name = computed ? stringOf(property) : nameOf(property);
  const selected =
    name === null && property?.type === "Identifier" && properties.length === 1
      ? properties[0]
      : properties.findLast((item) => keyOf(item) === name);
  return valueNode(selected);
}

export function classConstant(node: Node, constants: Map<string, Node>) {
  const id = node.type === "Identifier" ? node : node.object;
  const init = constants.get(nameOf(id) ?? "");
  if (
    !init ||
    id?.type !== "Identifier" ||
    isShadowed(id) ||
    !matchesBinding(id, init)
  )
    return undefined;
  if (id === node) return init;
  const held = unwrapped(init);
  return held && selectedMember(held, node);
}
