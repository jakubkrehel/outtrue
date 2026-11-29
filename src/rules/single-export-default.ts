import { nameOf, type Node } from "../lib/ast.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const COMPONENT_FILE = /\.[jt]sx$/;

const TYPE_DECLARATIONS = new Set([
  "TSDeclareFunction",
  "TSEnumDeclaration",
  "TSInterfaceDeclaration",
  "TSModuleDeclaration",
  "TSTypeAliasDeclaration",
]);

const FUNCTIONS = new Set(["ArrowFunctionExpression", "FunctionExpression"]);

// Only a plain function can become export default function. forwardRef, createContext, a class or a value can't.
function isPlainFunction(node: Node | undefined) {
  return (
    node?.type === "FunctionDeclaration" || FUNCTIONS.has(node?.type ?? "")
  );
}

function declared(program: Node | undefined, name: string) {
  for (const statement of program?.body ?? []) {
    const declaration =
      statement.type === "ExportNamedDeclaration"
        ? statement.declaration
        : statement;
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
      defaultFunction: boolean;
      name: string;
      node: Node;
      value: Node | string | undefined;
    }[] = [];
    let program: Node | undefined;
    return {
      ExportAllDeclaration(node: Node) {
        exports.push({ defaultFunction: false, name: "", node, value: "" });
      },
      ExportDefaultDeclaration(node: Node) {
        const { declaration } = node;
        exports.push({
          defaultFunction: declaration?.type === "FunctionDeclaration",
          name: nameOf(declaration?.id) ?? nameOf(declaration) ?? "",
          node,
          value:
            declaration?.type === "Identifier"
              ? (nameOf(declaration) ?? "")
              : declaration,
        });
      },
      ExportNamedDeclaration(node: Node) {
        const { declaration } = node;
        if (
          node.exportKind === "type" ||
          TYPE_DECLARATIONS.has(declaration?.type ?? "")
        ) {
          return;
        }
        for (const declarator of declaration?.declarations ?? []) {
          exports.push({
            defaultFunction: false,
            name: nameOf(declarator.id) ?? "",
            node,
            value: declarator.init,
          });
        }
        if (declaration && !declaration.declarations) {
          exports.push({
            defaultFunction: false,
            name: nameOf(declaration.id) ?? "",
            node,
            value: declaration,
          });
        }
        for (const specifier of node.specifiers ?? []) {
          if (specifier.exportKind !== "type") {
            exports.push({
              defaultFunction: false,
              name: nameOf(specifier.exported) ?? "",
              node,
              // A name passed on from another module can't be followed here.
              value: node.source ? undefined : (nameOf(specifier.local) ?? ""),
            });
          }
        }
      },
      Program(node: Node) {
        program = node;
      },
      "Program:exit"() {
        const [only] = exports;
        const value =
          typeof only?.value === "string"
            ? declared(program, only.value)
            : only?.value;
        if (
          exports.length === 1 &&
          only &&
          !only.defaultFunction &&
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
