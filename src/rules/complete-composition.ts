import {
  elementName,
  elementOf,
  nameOf,
  type Node,
  openingOf,
  rootOf,
} from "../lib/ast.ts";
import { attributeOf, expressionOf, hasSpread } from "../lib/elements.ts";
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
  written: string;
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

const TEXT = new Set([
  "BinaryExpression",
  "JSXEmptyExpression",
  "JSXText",
  "Literal",
  "TemplateLiteral",
  "UnaryExpression",
  "UpdateExpression",
]);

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
  if (node.type === "Identifier") {
    return !EMPTY.has(nameOf(node) ?? "");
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
  return !TEXT.has(node.type);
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
  ({
    file,
    isTest,
    options: { parts, primitives },
    project: { alias },
    report,
  }) => {
    if (isTest) {
      return {};
    }
    const open: Composition[] = [];
    const { collect, sources } = importedFrom(primitives, file, alias);
    const imported = new Map<string, string>();
    const nameIn = (opening: Node | undefined) => {
      const written = opening ? elementName(elementOf(opening)) : "";
      const [root = "", ...rest] = written.split(".");
      return [imported.get(root) ?? root, ...rest].join(".");
    };
    return {
      ImportDeclaration(node: Node) {
        collect(node);
        for (const specifier of node.specifiers ?? []) {
          const local = nameOf(specifier.local);
          const name = nameOf(specifier.imported);
          if (local && name && name !== "default" && sources.has(local)) {
            imported.set(local, name);
          }
        }
      },
      JSXElement(node: Node) {
        const opening = openingOf(node);
        const name = nameIn(opening);
        for (const composition of open) {
          if (
            (name === "slot" &&
              (node.type !== "JSXElement" || file.endsWith(".astro"))) ||
            name === "svelte:component" ||
            (name === "component" && node.type === "VElement")
          ) {
            composition.opaque = true;
          }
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
            opaque:
              hasSpread(opening) ||
              couldRenderPart(expressionOf(attributeOf(opening, "children"))),
            opening,
            written: elementName(elementOf(opening)),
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
          message: `<${composition.written}> is missing ${listed}. Use every required part, as in the component's full example.`,
          node: composition.opening,
        });
      },
      SvelteRenderTag() {
        for (const composition of open) composition.opaque = true;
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
  "elements",
);
