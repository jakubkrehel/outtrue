import { type Node } from "../lib/ast.ts";
import {
  folderOf,
  isTypeOnly,
  isUnder,
  matchesAny,
  resolveImport,
  SOURCE_FILE,
} from "../lib/paths.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

interface Scope {
  allowIn: string[];
  message?: string;
}

export const scopedImports = ratcheted<{ imports?: Record<string, Scope> }>(
  {
    imports: {
      additionalProperties: {
        additionalProperties: false,
        properties: {
          allowIn: { items: { type: "string" }, type: "array" },
          message: { type: "string" },
        },
        required: ["allowIn"],
        type: "object",
      },
      type: "object",
    },
  },
  (file, { imports = {} }, report, { alias }): Visitor => {
    const scopes = Object.entries(imports)
      .filter(([, { allowIn }]) => !matchesAny(file, allowIn))
      .map(([name, { allowIn, message }]) => ({
        allowIn,
        message,
        name,
        target: folderOf(name, alias).replace(SOURCE_FILE, ""),
      }));
    if (scopes.length === 0) {
      return {};
    }
    const visit = (node: Node) => {
      const source = node.source?.value;
      if (typeof source !== "string" || isTypeOnly(node)) {
        return;
      }
      const resolved = resolveImport(file, source, alias)?.replace(
        SOURCE_FILE,
        "",
      );
      const scope = scopes.find(
        ({ name, target }) =>
          isUnder(source, [name.replace(/\/$/, "")]) ||
          (resolved !== undefined && isUnder(resolved, [target])),
      );
      if (scope) {
        report({
          message: `${source} is only imported in ${scope.allowIn.join(", ")}. ${scope.message ?? "Move the code that needs it there, or add this file to allowIn."}`,
          node: node.source ?? node,
        });
      }
    };
    return {
      ExportAllDeclaration: visit,
      ExportNamedDeclaration: visit,
      ImportDeclaration: visit,
      ImportExpression: visit,
    };
  },
);
