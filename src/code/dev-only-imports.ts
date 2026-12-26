import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";

import { nameOf, type Node, type Visitor } from "../lib/ast.ts";
import { isFrom, isTypeOnly, sourceOf } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { isUnder, matchesAny } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

const ROUTE = /^(?:page|route|default)\.[jt]sx?$/;

const CONFIG_FILE = /(?:^|\/)[^/]*\.config\.[cm]?[jt]s$/;

const LAYOUTS = ["layout.tsx", "layout.jsx", "layout.ts", "layout.js"];

const FLAG =
  /^(?:__DEV__|NODE_ENV|(?:is|in)_?(?:dev|prod)(?:elopment|uction)?)$/i;

const GUARD =
  /NODE_ENV|\benv\b|__DEV__|\b(?:is|in)_?(?:dev|prod)(?:elopment|uction)?\b/i;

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

export const devOnlyImports = ratcheted(
  { allowIn: list([]), packages: list([]), routes: list([]) },
  ({
    file,
    isTest,
    options: { allowIn, packages, routes },
    project: { localFolder, root },
    report,
  }): Visitor => {
    const folder = routes
      .map(localFolder)
      .find((candidate) => isUnder(file, [candidate]));
    const isRoute = folder !== undefined && ROUTE.test(posix.basename(file));
    const checkImports =
      packages.length > 0 && !matchesAny(file, allowIn.map(localFolder));
    if (isTest || CONFIG_FILE.test(file) || (!checkImports && !isRoute)) {
      return {};
    }
    const lazy: Node[] = [];
    let guarded = false;
    return {
      Identifier(node: Node) {
        if (FLAG.test(nameOf(node) ?? "")) {
          guarded = true;
        }
      },
      ImportDeclaration(node: Node) {
        const source = sourceOf(node);
        if (
          checkImports &&
          source !== null &&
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
        if (checkImports && isFrom(sourceOf(node) ?? "", packages)) {
          lazy.push(node);
        }
      },
      MemberExpression(node: Node) {
        if (
          nameOf(node.property) === "NODE_ENV" ||
          nameOf(node.property) === "env" ||
          nameOf(node.object) === "env"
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
