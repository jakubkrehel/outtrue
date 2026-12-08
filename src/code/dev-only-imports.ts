import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";

import { nameOf, type Node } from "../lib/ast.ts";
import { isFrom, isTypeOnly, isUnder, matchesAny } from "../lib/paths.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const ROUTE = /^(?:page|route|default)\.[jt]sx?$/;

const LAYOUTS = ["layout.tsx", "layout.jsx", "layout.ts", "layout.js"];

const GUARD = /NODE_ENV|import\.meta\.env\.(?:DEV|PROD|MODE)/;

function guardedAbove(root: string, file: string, top: string) {
  let folder = posix.dirname(file);
  while (isUnder(folder, [top])) {
    for (const layout of LAYOUTS) {
      const path = join(root, folder, layout);
      if (existsSync(path) && GUARD.test(readFileSync(path, "utf8"))) {
        return true;
      }
    }
    folder = posix.dirname(folder);
  }
  return false;
}

export const devOnlyImports = ratcheted<{
  allowIn?: string[];
  packages?: string[];
  routes?: string[];
}>(
  {
    allowIn: { items: { type: "string" }, type: "array" },
    packages: { items: { type: "string" }, type: "array" },
    routes: { items: { type: "string" }, type: "array" },
  },
  (
    file,
    { allowIn = [], packages = [], routes = [] },
    report,
    { localFolder, root },
  ): Visitor => {
    const folder = routes
      .map(localFolder)
      .find((candidate) => isUnder(file, [candidate]));
    const isRoute = folder !== undefined && ROUTE.test(posix.basename(file));
    if (matchesAny(file, allowIn) || (packages.length === 0 && !isRoute)) {
      return {};
    }
    const lazy: Node[] = [];
    let guarded = false;
    return {
      Identifier(node: Node) {
        if (nameOf(node) === "__DEV__") {
          guarded = true;
        }
      },
      ImportDeclaration(node: Node) {
        const source = node.source?.value;
        if (
          typeof source === "string" &&
          !isTypeOnly(node) &&
          isFrom(source, packages)
        ) {
          report({
            message: `${source} is a dev tool, and a static import ships it to production. Load it with import("${source}") behind process.env.NODE_ENV === "development".`,
            node: node.source ?? node,
          });
        }
      },
      ImportExpression(node: Node) {
        const source = node.source?.value;
        if (typeof source === "string" && isFrom(source, packages)) {
          lazy.push(node);
        }
      },
      MemberExpression(node: Node) {
        const property = nameOf(node.property) ?? "";
        if (
          property === "NODE_ENV" ||
          (["DEV", "MODE", "PROD"].includes(property) &&
            nameOf(node.object?.property) === "env")
        ) {
          guarded = true;
        }
      },
      "Program:exit"(program: Node) {
        if (guarded) {
          return;
        }
        for (const node of lazy) {
          const source = String(node.source?.value);
          report({
            message: `import("${source}") loads a dev tool and nothing in this file checks the environment. Wrap it in process.env.NODE_ENV === "development".`,
            node,
          });
        }
        if (isRoute && !guardedAbove(root, file, folder)) {
          report({
            message: `${file} is a dev-only route that production still serves. Call notFound() unless process.env.NODE_ENV is "development", here or in a layout above it.`,
            node: program,
          });
        }
      },
    };
  },
);
