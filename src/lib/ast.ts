import { unescaped } from "./entities.ts";

export interface Node {
  alternate?: Node;
  argument?: Node;
  arguments?: Node[];
  attributes?: Node[];
  body?: Node[];
  callee?: Node;
  children?: Node[];
  computed?: boolean;
  consequent?: Node;
  declaration?: Node;
  declare?: boolean;
  declarations?: Node[];
  directive?: boolean;
  elements?: (Node | null)[];
  exported?: Node;
  exportKind?: string;
  expression?: Node;
  expressions?: Node[];
  id?: Node;
  imported?: Node;
  importKind?: string;
  init?: Node;
  key?: Node;
  kind?: string;
  left?: Node;
  loc?: {
    end: { column: number; line: number };
    start: { column: number; line: number };
  };
  local?: Node;
  name?: Node | string;
  namespace?: Node;
  object?: Node;
  openingElement?: Node;
  operator?: string;
  param?: Node;
  params?: Node[];
  parent?: Node;
  properties?: Node[];
  property?: Node;
  quasis?: Node[];
  range?: [number, number];
  raw?: string;
  rawName?: string;
  references?: { id: Node; variable?: object | null }[];
  right?: Node;
  startTag?: Node;
  source?: Node;
  specifiers?: Node[];
  templateBody?: Node;
  test?: Node;
  type: string;
  typeAnnotation?: Node;
  types?: Node[];
  variables?: { id: Node }[];
  value?:
    | Node
    | Node[]
    | { cooked?: string | null }
    | string
    | number
    | boolean
    | null;
}

export type Visitor = Record<string, (node: Node) => void>;

interface Edit {
  range: [number, number];
  text: string;
}

export interface Fixer {
  replaceTextRange: (range: [number, number], text: string) => Edit;
}

export interface Report {
  fix?: ((fixer: Fixer) => Edit) | undefined;
  message: string;
  node: Node;
}

export function valueNode(node: Node | undefined): Node | undefined {
  if (node?.type === "SvelteAttribute" && Array.isArray(node.value)) {
    return node.value.length === 1 ? node.value[0] : undefined;
  }
  if (node?.type === "SvelteDirective") return node.expression;
  const value = node?.value;
  return typeof value === "object" && value !== null && "type" in value
    ? value
    : undefined;
}

export function cookedOf(quasi: Node) {
  const { value } = quasi;
  return typeof value === "object" && value !== null && "cooked" in value
    ? value.cooked
    : undefined;
}

export function nameOf(node: Node | undefined) {
  return typeof node?.name === "string" ? node.name : null;
}

export function keyOf(property: Node) {
  if (property.type !== "Property") {
    return null;
  }
  const { key } = property;
  if (typeof key?.value === "string") {
    return key.value;
  }
  return property.computed ? null : nameOf(key);
}

export function stringOf(node: Node | undefined) {
  const value = node?.value;
  if (typeof value !== "string") {
    return null;
  }
  const raw = node?.raw;
  if (raw === undefined) {
    return value;
  }
  // Oxlint leaves the entities in a JSX string's value and ESLint decodes them, so both read the raw text.
  if (node?.type === "JSXText") {
    return unescaped(raw);
  }
  // Astro also permits unquoted attributes.
  return node?.parent?.type === "JSXAttribute" && /^["']/.test(raw)
    ? unescaped(raw.slice(1, -1))
    : value;
}

// Keep parser nodes intact for ESLint ranges and scope lookups. Consumers
// only need these four kinds when reading markup children and attributes.
export function markupKind(node: Node | undefined) {
  switch (node?.type) {
    case "JSXElement":
    case "VElement":
    case "SvelteElement":
      return "element";
    case "JSXText":
    case "VText":
    case "SvelteText":
      return "text";
    case "JSXExpressionContainer":
    case "VExpressionContainer":
    case "SvelteMustacheTag":
      return "expression";
    case "Literal":
    case "VLiteral":
    case "SvelteLiteral":
      return "literal";
    default:
      return undefined;
  }
}

export function isSpread(node: Node) {
  return (
    node.type === "JSXSpreadAttribute" ||
    node.type === "SvelteSpreadAttribute" ||
    (node.type === "VAttribute" &&
      nameOf(directiveOf(node)) === "bind" &&
      node.key?.argument?.type !== "VIdentifier")
  );
}

export function isContentOutlet(node: Node, name: string) {
  return (
    (name === "slot" && (node.type !== "JSXElement" || inAstro(node))) ||
    name === "svelte:component" ||
    (name === "component" && node.type === "VElement")
  );
}

function inAstro(node: Node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === "AstroFragment") return true;
  }
  return false;
}

export function directiveOf(node: Node) {
  return typeof node.key?.name === "object" ? node.key.name : undefined;
}

export function attributeName(node: Node | undefined) {
  if (
    node?.type === "SvelteAttribute" ||
    node?.type === "SvelteShorthandAttribute"
  )
    return nameOf(node.key);
  if (node?.type === "SvelteStyleDirective")
    return `style:${nameOf(directiveOf(node))}`;
  if (node?.type === "SvelteDirective") {
    const name = nameOf(directiveOf(node));
    if (node.kind === "Class" && name) return `class:${name}`;
    return node.kind === "Binding" ? name : null;
  }
  if (node?.type === "VAttribute") {
    if (!node.directive) return node.key?.rawName ?? null;
    const key = node.key;
    return nameOf(directiveOf(node)) === "bind" &&
      key?.argument?.type === "VIdentifier"
      ? (key.argument.rawName ?? null)
      : null;
  }
  if (
    typeof node?.name === "object" &&
    node.name.type === "JSXNamespacedName" &&
    elementName(node.name) === "class:list" &&
    inAstro(node)
  )
    return "class:list";
  return typeof node?.name === "object" ? nameOf(node.name) : null;
}

export const CLASS_ATTRIBUTES = new Set(["class", "className"]);

export function isClassAttribute(node: Node | undefined) {
  if (node?.type === "SvelteDirective") return node.kind === "Class";
  if (node?.type === "SvelteAttribute" || node?.type === "VAttribute") {
    return attributeName(node) === "class";
  }
  if (
    node?.type !== "JSXAttribute" &&
    node?.type !== "AstroTemplateLiteralAttribute"
  )
    return false;
  const name = attributeName(node);
  return name === "class:list" || CLASS_ATTRIBUTES.has(name ?? "");
}

export function openingOf(element: Node) {
  return element.openingElement ?? element.startTag;
}

export function elementOf(opening: Node): Node | undefined {
  if (opening.type === "VStartTag") return opening.parent;
  if (opening.type === "SvelteStartTag") {
    const name = opening.parent?.name;
    return typeof name === "object" ? name : undefined;
  }
  return typeof opening.name === "object" ? opening.name : undefined;
}

export function programOf(node: Node) {
  let top = node;
  while (top.parent) {
    top = top.parent;
  }
  return top;
}

export function rootOf(node: Node | undefined): string | null {
  if (
    node?.type === "JSXMemberExpression" ||
    node?.type === "SvelteMemberExpressionName"
  ) {
    return rootOf(node.object);
  }
  if (node?.type === "VElement") return elementName(node).split(".")[0] ?? null;
  return nameOf(node);
}

export function elementName(node: Node | undefined): string {
  if (
    node?.type === "JSXMemberExpression" ||
    node?.type === "SvelteMemberExpressionName"
  ) {
    return `${elementName(node.object)}.${nameOf(node.property) ?? ""}`;
  }
  if (node?.type === "VElement") {
    const written = node.rawName ?? "";
    return written.includes("-") && !written.includes(".")
      ? written
          .split("-")
          .map((part) => (part[0]?.toUpperCase() ?? "") + part.slice(1))
          .join("")
      : written;
  }
  if (node?.type === "JSXNamespacedName") {
    const name = typeof node.name === "object" ? node.name : undefined;
    return `${nameOf(node.namespace) ?? ""}:${nameOf(name) ?? ""}`;
  }
  return nameOf(node) ?? "";
}

const TYPE_WRAPPERS = new Set([
  "TSIntersectionType",
  "TSParenthesizedType",
  "TSTypeLiteral",
  "TSUnionType",
]);

export const CALLBACKS = new Set([
  "ArrowFunctionExpression",
  "FunctionExpression",
]);
export const FUNCTIONS = new Set([...CALLBACKS, "FunctionDeclaration"]);

export function some(node: Node, matches: (node: Node) => boolean): boolean {
  if (matches(node)) {
    return true;
  }
  return Object.entries(node).some(([key, held]) => {
    const children: unknown[] = Array.isArray(held) ? held : [held];
    return (
      key !== "parent" &&
      !(
        key === "property" &&
        node.type === "MemberExpression" &&
        !node.computed
      ) &&
      !(key === "key" && node.type === "Property" && !node.computed) &&
      children.some(
        (child) =>
          typeof child === "object" &&
          child !== null &&
          "type" in child &&
          some(child as Node, matches),
      )
    );
  });
}

export function nodesIn(node: Node): Node[] {
  return [
    node,
    ...Object.entries(node).flatMap(([key, held]) => {
      const children: unknown[] = Array.isArray(held) ? held : [held];
      return key === "parent"
        ? []
        : children.flatMap((child) =>
            typeof child === "object" && child !== null && "type" in child
              ? nodesIn(child as Node)
              : [],
          );
    }),
  ];
}

const EXPRESSION_WRAPPERS = new Set([
  "ParenthesizedExpression",
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
]);

export function unwrapped(node: Node | null | undefined) {
  let held = node ?? undefined;
  while (held && EXPRESSION_WRAPPERS.has(held.type)) {
    held = held.expression;
  }
  return held;
}

export function holderOf(node: Node) {
  let holder = node.parent;
  while (holder && EXPRESSION_WRAPPERS.has(holder.type)) {
    holder = holder.parent;
  }
  return holder;
}

export const COMPONENT_WRAPPERS = new Set(["forwardRef", "memo"]);

export function isComponent(fn: Node) {
  if (fn.id) {
    return /^[A-Z]/.test(nameOf(fn.id) ?? "");
  }
  let held = fn;
  let holder = fn.parent;
  let wrapped = false;
  while (holder) {
    if (EXPRESSION_WRAPPERS.has(holder.type)) {
      held = holder;
      holder = holder.parent;
    } else if (
      holder.type === "CallExpression" &&
      holder.arguments?.[0] === held
    ) {
      wrapped ||= COMPONENT_WRAPPERS.has(lastName(holder.callee) ?? "");
      held = holder;
      holder = holder.parent;
    } else {
      break;
    }
  }
  if (holder?.type === "VariableDeclarator") {
    return /^[A-Z]/.test(nameOf(holder.id) ?? "");
  }
  return wrapped || holder?.type === "ExportDefaultDeclaration";
}

export function isPropsMember(member: Node) {
  let holder = member.parent;

  while (holder && TYPE_WRAPPERS.has(holder.type)) {
    holder = holder.parent;
  }

  if (holder?.type === "TSInterfaceBody") {
    holder = holder.parent;
  }

  if (
    holder?.type === "TSInterfaceDeclaration" ||
    holder?.type === "TSTypeAliasDeclaration"
  ) {
    return (nameOf(holder.id) ?? "").endsWith("Props");
  }

  const parameter = holder?.type === "TSTypeAnnotation" ? holder.parent : null;
  const owner = parameter?.parent;

  return (
    owner !== undefined &&
    FUNCTIONS.has(owner.type) &&
    owner.params?.[0] === parameter &&
    isComponent(owner)
  );
}

export function innerRange(node: Node, text: string) {
  const [start, end] = node.range ?? [];

  if (start === undefined || end === undefined) return undefined;
  if (node.type === "SvelteLiteral" && end - start === text.length)
    return [start, end] as const;
  if (
    (node.type === "Literal" || node.type === "VLiteral") &&
    end - start === text.length + 2
  ) {
    return [start + 1, end - 1] as const;
  }
  return undefined;
}

export function statementsOf(node: Node | undefined): Node[] {
  const body: unknown = node?.body;
  if (Array.isArray(body)) {
    return body as Node[];
  }
  const held = body as Node | undefined;
  if (held?.type === "BlockStatement") {
    return statementsOf(held);
  }
  return held ? [held] : [];
}

export function lastName(node: Node | undefined) {
  return node?.type === "MemberExpression"
    ? nameOf(node.property)
    : nameOf(node);
}

export function propertyOf(object: Node | null | undefined, key: string) {
  return valueNode(
    (object?.properties ?? []).find((property) => keyOf(property) === key),
  );
}
