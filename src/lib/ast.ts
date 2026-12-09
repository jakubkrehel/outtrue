export interface Node {
  alternate?: Node;
  argument?: Node;
  arguments?: Node[];
  attributes?: Node[];
  body?: Node[];
  callee?: Node;
  children?: Node[];
  consequent?: Node;
  declaration?: Node;
  declare?: boolean;
  declarations?: Node[];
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
  left?: Node;
  loc?: {
    end: { column: number; line: number };
    start: { column: number; line: number };
  };
  local?: Node;
  name?: Node | string;
  object?: Node;
  openingElement?: Node;
  operator?: string;
  params?: Node[];
  parent?: Node;
  properties?: Node[];
  property?: Node;
  quasis?: Node[];
  range?: [number, number];
  right?: Node;
  source?: Node;
  specifiers?: Node[];
  type: string;
  typeAnnotation?: Node;
  types?: Node[];
  value?: Node | { cooked?: string | null } | string | number | boolean | null;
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

export function valueNode(node: Node | undefined) {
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

export function declarationsOf(program: Node) {
  return (program.body ?? []).map((statement) =>
    statement.type === "ExportNamedDeclaration"
      ? statement.declaration
      : statement,
  );
}

export function attributeName(node: Node | undefined) {
  return typeof node?.name === "object" ? nameOf(node.name) : null;
}

export const CLASS_ATTRIBUTES = new Set(["class", "className"]);

export function isClassAttribute(node: Node | undefined) {
  return (
    node?.type === "JSXAttribute" &&
    CLASS_ATTRIBUTES.has(attributeName(node) ?? "")
  );
}

export function elementOf(opening: Node) {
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
  if (node?.type === "JSXMemberExpression") {
    return rootOf(node.object);
  }
  return nameOf(node);
}

export function elementName(node: Node | undefined): string {
  if (node?.type === "JSXMemberExpression") {
    return `${elementName(node.object)}.${nameOf(node.property) ?? ""}`;
  }
  return nameOf(node) ?? "";
}

const TYPE_WRAPPERS = new Set([
  "TSIntersectionType",
  "TSParenthesizedType",
  "TSTypeLiteral",
  "TSUnionType",
]);

export const FUNCTIONS = new Set([
  "ArrowFunctionExpression",
  "FunctionDeclaration",
  "FunctionExpression",
]);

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
    owner.params?.[0] === parameter
  );
}

export function innerRange(node: Node, text: string) {
  const [start, end] = node.range ?? [];

  return node.type === "Literal" &&
    start !== undefined &&
    end !== undefined &&
    end - start === text.length + 2
    ? ([start + 1, end - 1] as const)
    : undefined;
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

export function mentions(node: Node | undefined, names: Set<string>): boolean {
  if (!node) {
    return false;
  }
  if (node.type === "Identifier" && names.has(nameOf(node) ?? "")) {
    return true;
  }
  return Object.entries(node).some(([key, held]) => {
    const children: unknown[] = Array.isArray(held) ? held : [held];
    return (
      key !== "parent" &&
      children.some(
        (child) =>
          typeof child === "object" &&
          child !== null &&
          "type" in child &&
          mentions(child as Node, names),
      )
    );
  });
}

export function lastName(node: Node | undefined) {
  return node?.type === "MemberExpression"
    ? nameOf(node.property)
    : nameOf(node);
}
