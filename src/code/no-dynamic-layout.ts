import { posix } from "node:path";

import { nameOf, type Node } from "../lib/ast.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const LAYOUT = /^layout\.[jt]sx?$/;

const REQUEST = new Set(["cookies", "draftMode", "headers"]);

export const noDynamicLayout = ratcheted<{ functions?: string[] }>(
  { functions: { items: { type: "string" }, type: "array" } },
  (file, { functions = [] }, report): Visitor => {
    if (!LAYOUT.test(posix.basename(file))) {
      return {};
    }
    const readers = new Map(functions.map((name) => [name, name]));
    return {
      CallExpression(node: Node) {
        const reader = readers.get(nameOf(node.callee) ?? "");
        if (reader) {
          report({
            message: `${reader}() in a layout reads the request, so every page under it renders per request and navigation waits for it. Read it in the page or component that needs it.`,
            node,
          });
        }
      },
      ImportDeclaration(node: Node) {
        if (node.source?.value !== "next/headers") {
          return;
        }
        for (const specifier of node.specifiers ?? []) {
          const imported = nameOf(
            "imported" in specifier ? (specifier.imported as Node) : undefined,
          );
          const local = nameOf(specifier.local);
          if (local && imported && REQUEST.has(imported)) {
            readers.set(local, imported);
          }
        }
      },
    };
  },
);
