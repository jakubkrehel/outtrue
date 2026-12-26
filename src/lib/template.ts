import {
  isClassAttribute,
  type Node,
  programOf,
  type Visitor,
  rootOf,
} from "./ast.ts";

import { isShadowed } from "./bindings.ts";
import { type Shape } from "./options.ts";
import { ratcheted, type RuleCreator } from "./ratchet.ts";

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

export function scriptStatements(program: Node) {
  return (program.body ?? []).flatMap((node) =>
    node.type === "SvelteScriptElement" ? (node.body ?? []) : [node],
  );
}

function definitions(node: Node) {
  const source = sources.get(programOf(node));
  return source
    ?.getScope?.(node)
    .references.find((ref) => ref.identifier === node)?.resolved?.defs;
}

// Component tags in Vue aren't expression references. The parser records
// v-for and slot bindings on the elements that introduce them.
export function importedRoot(node: Node | undefined): string | null {
  if (!node) return null;
  if (node.type === "JSXIdentifier" && isShadowed(node)) return null;
  if (
    node.type === "SvelteMemberExpressionName" ||
    node.type === "JSXMemberExpression"
  )
    return importedRoot(node.object);
  const name = rootOf(node);
  if (node.type === "VElement") {
    for (let scope: Node | undefined = node; scope; scope = scope.parent) {
      if (scope.variables?.some((variable) => variable.id.name === name))
        return null;
    }
  }
  if (node.type === "Identifier" && sources.has(programOf(node))) {
    const defs = definitions(node);
    if (!defs?.some((def) => def.node.type.startsWith("Import"))) return null;
  }
  return name;
}

// Vue decodes entities even in unquoted attributes. A range two characters
// longer than the value doesn't necessarily include a pair of quotes.
export function quotedVerbatim(node: Node, text: string) {
  if (node.type !== "VLiteral") return true;
  const raw = sources.get(programOf(node))?.getText(node);
  return raw === `"${text}"` || raw === `'${text}'`;
}

// Template locals (each blocks, snippet parameters and slot props) can
// shadow a script constant without introducing a JavaScript block.
export function matchesBinding(identifier: Node, binding: Node) {
  const root = programOf(identifier);
  const source = sources.get(root);
  if (!source) return true;
  if (root.type === "VDocumentFragment") {
    return isScriptReference(identifier);
  }
  const defs = definitions(identifier);
  if (defs?.length !== 1) return false;
  const declaration = defs[0]?.node;
  return declaration === binding || declaration?.init === binding;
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

// Install framework listeners before the baseline wraps Program:exit.
// Ordinary JavaScript rules never subscribe to template events.
export function markupRule<Given extends Shape>(
  shape: Given,
  create: RuleCreator<Given>,
) {
  return ratcheted(shape, (context) => {
    const visitor = create(context);
    const source = context.source;
    const services = source.parserServices;
    const { TemplateContent, ...script } = visitor;
    if (
      !services?.isAstro &&
      !services?.isSvelte &&
      !services?.defineTemplateBodyVisitor
    )
      return script;
    const imports = services.isSvelte && script["ImportDeclaration"];
    if (imports) delete script["ImportDeclaration"];
    script["Program"] = (program) => {
      remember(program, source);
      // Svelte allows the script to follow the markup that uses its imports.
      if (imports) {
        for (const statement of scriptStatements(program)) {
          if (statement.type === "ImportDeclaration") imports(statement);
        }
      }
      visitor["Program"]?.(program);
    };
    const enter = (node: Node) => {
      visitor["JSXElement"]?.(node);
      if (node.startTag) visitor["JSXOpeningElement"]?.(node.startTag);
    };
    const exit = (node: Node) => visitor["JSXElement:exit"]?.(node);
    const attribute = (node: Node) => {
      if (isClassAttribute(node)) visitor["JSXAttribute"]?.(node);
    };
    if (services.isSvelte) {
      script["SvelteElement"] = (node) => {
        enter(node);
        for (const attr of node.startTag?.attributes ?? []) attribute(attr);
      };
      script["SvelteElement:exit"] = exit;
      if (TemplateContent) script["SvelteRenderTag"] = TemplateContent;
    } else if (services.defineTemplateBodyVisitor) {
      const template: Visitor = {
        VElement: enter,
        "VElement:exit": exit,
        VAttribute: attribute,
      };
      if (script["CallExpression"])
        template["CallExpression"] = script["CallExpression"];
      return services.defineTemplateBodyVisitor(template, script);
    } else {
      script["AstroTemplateLiteralAttribute"] = attribute;
    }
    return script;
  });
}

export function isTemplateAttribute(node: Node) {
  return isClassAttribute(node) && sources.has(programOf(node));
}

function isScriptReference(identifier: Node) {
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
