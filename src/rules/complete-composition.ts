import {
  elementName,
  elementOf,
  nameOf,
  type Node,
  rootOf,
} from "../lib/ast.ts";
import { importedFrom } from "../lib/imports.ts";
import { folders, option } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

type Part = string | string[];

interface Composition {
  missing: Part[];
  name: string;
  node: Node;
  opaque: boolean;
  opening: Node;
}

function isChildrenExpression(node: Node | undefined) {
  return (
    (node?.type === "Identifier" && nameOf(node) === "children") ||
    (node?.type === "MemberExpression" && nameOf(node.property) === "children")
  );
}

const WRAPPERS = new Set([
  "ChainExpression",
  "JSXExpressionContainer",
  "ParenthesizedExpression",
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
]);

const UNKNOWN = new Set(["CallExpression", "Identifier", "MemberExpression"]);

const EMPTY = new Set(["Infinity", "NaN", "undefined"]);

function isComponent(element: Node) {
  const name = element.openingElement
    ? elementOf(element.openingElement)
    : undefined;
  const first = elementName(name)[0];
  return (
    name?.type === "JSXMemberExpression" ||
    (first !== undefined && first !== first.toLowerCase())
  );
}

function couldRenderPart(node: Node | null | undefined): boolean {
  if (!node) {
    return false;
  }
  if (node.type === "Identifier" && EMPTY.has(nameOf(node) ?? "")) {
    return false;
  }
  if (UNKNOWN.has(node.type)) {
    return true;
  }
  if (WRAPPERS.has(node.type)) {
    return couldRenderPart(node.expression);
  }
  if (node.type === "JSXElement") {
    return isComponent(node);
  }
  if (node.type === "JSXFragment") {
    return (node.children ?? []).some(couldRenderPart);
  }
  if (node.type === "ArrayExpression") {
    return (node.elements ?? []).some(couldRenderPart);
  }
  if (node.type === "LogicalExpression") {
    return (
      (node.operator !== "&&" && couldRenderPart(node.left)) ||
      couldRenderPart(node.right)
    );
  }
  if (node.type === "ConditionalExpression") {
    return couldRenderPart(node.consequent) || couldRenderPart(node.alternate);
  }
  return false;
}

export const completeComposition = ratcheted(
  {
    parts: option<Record<string, Part[]>>({
      additionalProperties: {
        items: {
          anyOf: [
            { type: "string" },
            { items: { type: "string" }, type: "array" },
          ],
        },
        type: "array",
      },
      type: "object",
    })({}),
    primitives: folders("design-system/components"),
  },
  ({ file, options: { parts, primitives }, project: { alias }, report }) => {
    const open: Composition[] = [];
    const { collect, sources } = importedFrom(primitives, file, alias);
    return {
      ImportDeclaration: collect,
      JSXElement(node: Node) {
        const opening = node.openingElement;
        const name = opening ? elementName(elementOf(opening)) : "";
        for (const composition of open) {
          composition.missing = composition.missing.filter(
            (part) => !(Array.isArray(part) ? part : [part]).includes(name),
          );
          const family = new Set([
            composition.name,
            ...(parts[composition.name] ?? []).flat(),
          ]);
          if (
            node.parent === composition.node &&
            name[0] !== name[0]?.toLowerCase() &&
            !family.has(name)
          ) {
            composition.opaque = true;
          }
        }
        const required = parts[name];
        if (
          opening &&
          required &&
          sources.has(rootOf(elementOf(opening)) ?? "")
        ) {
          open.push({
            missing: [...required],
            name,
            node,
            opaque: false,
            opening,
          });
        }
      },
      "JSXElement:exit"(node: Node) {
        const composition = open.at(-1);
        if (composition?.node !== node) {
          return;
        }
        open.pop();
        if (composition.opaque || composition.missing.length === 0) {
          return;
        }
        const listed = composition.missing
          .map((part) => (Array.isArray(part) ? part.join(" or ") : part))
          .join(", ");
        report({
          message: `<${composition.name}> is missing ${listed}. Use every required part, as in the component's full example.`,
          node: composition.opening,
        });
      },
      JSXExpressionContainer(node: Node) {
        for (const composition of open) {
          if (
            isChildrenExpression(node.expression) ||
            (node.parent === composition.node &&
              couldRenderPart(node.expression))
          ) {
            composition.opaque = true;
          }
        }
      },
      JSXFragment(node: Node) {
        for (const composition of open) {
          if (node.parent === composition.node && couldRenderPart(node)) {
            composition.opaque = true;
          }
        }
      },
      JSXSpreadAttribute(node: Node) {
        const composition = open.at(-1);
        if (composition && node.parent === composition.opening) {
          composition.opaque = true;
        }
      },
    };
  },
);
