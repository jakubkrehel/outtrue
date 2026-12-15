import { isClassAttribute, type Node, programOf, type Visitor } from "./ast.ts";

interface Reference {
  identifier: Node;
  resolved?: { defs: { node: Node }[] } | null;
}

export interface TemplateSource {
  getText: (node?: Node) => string;
  parserServices?: {
    isSvelte?: boolean;
    isAstro?: boolean;
    defineTemplateBodyVisitor?: (template: Visitor, script: Visitor) => Visitor;
  };
  getScope?: (node: Node) => { references: Reference[] };
}

// Vue keeps its template in a separate document. Only <script setup> exposes
// its top-level bindings directly to that document.
const scripts = new WeakMap<Node, Node>();
const sources = new WeakMap<Node, TemplateSource>();

export function scriptOf(root: Node) {
  return scripts.get(root) ?? root;
}

export function inTemplateFile(node: Node) {
  return sources.has(programOf(node));
}

// Vue decodes entities even in unquoted attributes. A range two characters
// longer than the value doesn't necessarily include a pair of quotes.
export function quotedVerbatim(node: Node, text: string) {
  const raw = sources.get(programOf(node))?.getText(node);
  return raw === `"${text}"` || raw === `'${text}'`;
}

// Template locals (each blocks, snippet parameters and slot props) can
// shadow a script constant without introducing a JavaScript block.
export function matchesBinding(identifier: Node, init: Node) {
  const root = programOf(identifier);
  const source = sources.get(root);
  if (!source) return true;
  if (root.type === "VDocumentFragment") {
    for (let parent = identifier.parent; parent; parent = parent.parent) {
      if (parent.type === "VExpressionContainer") {
        return (
          parent.references?.some(
            (ref) => ref.id === identifier && !ref.variable,
          ) === true
        );
      }
    }
    return false;
  }
  const reference = source
    .getScope?.(identifier)
    .references.find((ref) => ref.identifier === identifier);
  const defs = reference?.resolved?.defs;
  return defs?.length === 1 && defs[0]?.node.init === init;
}

function remember(program: Node, source: TemplateSource) {
  if (sources.has(program)) return;
  sources.set(program, source);
  const document = program.templateBody?.parent;
  if (!document) return;
  sources.set(document, source);
  const blocks =
    document.children?.filter((child) => child.name === "script") ?? [];
  if (
    blocks.length === 1 &&
    blocks[0]?.startTag?.attributes?.some((attr) => attr.key?.name === "setup")
  ) {
    scripts.set(document, program);
  }
}

// Only rules that opt in receive native template nodes. Keeping the original
// nodes preserves parser scope, source ranges and the identity used to deduplicate reports.
export function templateVisitor(
  visitor: Visitor,
  source: TemplateSource,
  markup: "classes" | "elements",
): Visitor {
  const services = source.parserServices;
  const attribute = visitor["JSXAttribute"];
  if (
    !services?.isAstro &&
    !services?.isSvelte &&
    !services?.defineTemplateBodyVisitor
  ) {
    return visitor;
  }
  const visit = (node: Node) => {
    if (
      node.parent?.type === "SvelteStartTag" &&
      node.parent.parent?.type !== "SvelteElement"
    )
      return;
    if (isClassAttribute(node)) attribute?.(node);
  };
  const script = {
    ...visitor,
    Program(node: Node) {
      remember(node, source);
      visitor["Program"]?.(node);
    },
  };
  const element = (node: Node) => {
    visitor["JSXElement"]?.(node);
    if (node.startTag) visitor["JSXOpeningElement"]?.(node.startTag);
  };
  const exit = (node: Node) => visitor["JSXElement:exit"]?.(node);
  if (services.isSvelte) {
    return markup === "elements"
      ? { ...script, SvelteElement: element, "SvelteElement:exit": exit }
      : { ...script, SvelteAttribute: visit, SvelteDirective: visit };
  }
  if (services.defineTemplateBodyVisitor) {
    // Register before ratcheted wraps Program:exit so the baseline sees template reports.
    return services.defineTemplateBodyVisitor(
      markup === "elements"
        ? { VElement: element, "VElement:exit": exit }
        : { VAttribute: visit },
      script,
    );
  }
  return { ...script, AstroTemplateLiteralAttribute: visit };
}
