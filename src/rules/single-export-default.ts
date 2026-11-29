import { declarationsOf, nameOf, type Node } from "../lib/ast.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const COMPONENT_FILE = /\.[jt]sx$/;

const TYPE_DECLARATIONS = new Set([
  "TSDeclareFunction",
  "TSInterfaceDeclaration",
  "TSTypeAliasDeclaration",
]);

const FUNCTIONS = new Set(["ArrowFunctionExpression", "FunctionExpression"]);

function isPlainFunction(node: Node | undefined) {
  return (
    node?.type === "FunctionDeclaration" || FUNCTIONS.has(node?.type ?? "")
  );
}

function declared(program: Node, name: string) {
  for (const declaration of declarationsOf(program)) {
    if (nameOf(declaration?.id) === name) {
      return declaration;
    }
    const declarator = (declaration?.declarations ?? []).find(
      (candidate) => nameOf(candidate.id) === name,
    );
    if (declarator) {
      return declarator.init;
    }
  }
  return undefined;
}

export const singleExportDefault = ratcheted<Record<string, never>>(
  {},
  (file, _options, report): Visitor => {
    if (!COMPONENT_FILE.test(file)) {
      return {};
    }
    const exports: {
      local?: string | null;
      name: string;
      node: Node;
      value?: Node | undefined;
    }[] = [];
    return {
      ExportAllDeclaration(node: Node) {
        exports.push({ name: "", node });
      },
      ExportDefaultDeclaration(node: Node) {
        const { declaration } = node;
        exports.push({
          name: nameOf(declaration?.id) ?? nameOf(declaration) ?? "",
          node,
          ...(declaration?.type === "Identifier"
            ? { local: nameOf(declaration) }
            : { value: declaration }),
        });
      },
      ExportNamedDeclaration(node: Node) {
        const { declaration } = node;
        if (
          node.exportKind === "type" ||
          declaration?.declare === true ||
          TYPE_DECLARATIONS.has(declaration?.type ?? "")
        ) {
          return;
        }
        for (const declarator of declaration?.declarations ?? []) {
          exports.push({
            name: nameOf(declarator.id) ?? "",
            node,
            value: declarator.init,
          });
        }
        if (declaration && !declaration.declarations) {
          exports.push({
            name: nameOf(declaration.id) ?? "",
            node,
            value: declaration,
          });
        }
        for (const specifier of node.specifiers ?? []) {
          if (specifier.exportKind !== "type") {
            exports.push({
              local: node.source ? null : nameOf(specifier.local),
              name: nameOf(specifier.exported) ?? "",
              node,
            });
          }
        }
      },
      "Program:exit"(program: Node) {
        const [only] = exports;
        const value =
          only?.value ??
          (only?.local ? declared(program, only.local) : undefined);
        const defaultFunction =
          only?.node.type === "ExportDefaultDeclaration" &&
          only.value?.type === "FunctionDeclaration";
        if (
          exports.length === 1 &&
          only &&
          !defaultFunction &&
          isPlainFunction(value) &&
          /^[A-Z][A-Za-z\d]*$/.test(only.name) &&
          only.name !== only.name.toUpperCase()
        ) {
          report({
            message: `${only.name} is the only export of this file. Write it as export default function ${only.name}().`,
            node: only.node,
          });
        }
      },
    };
  },
);
