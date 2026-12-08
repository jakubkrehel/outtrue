import { type Node, valueNode } from "../lib/ast.ts";
import { keyOf } from "../lib/elements.ts";
import { folderOf, isUnder, SOURCE_FILE } from "../lib/paths.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

export const springTokens = ratcheted<{ tokens?: string }>(
  { tokens: { type: "string" } },
  (file, { tokens }, report, { alias }): Visitor => {
    if (
      !tokens ||
      isUnder(file.replace(SOURCE_FILE, ""), [
        folderOf(tokens, alias).replace(SOURCE_FILE, ""),
      ])
    ) {
      return {};
    }
    return {
      Property(node: Node) {
        if (keyOf(node) === "type" && valueNode(node)?.value === "spring") {
          report({
            message: `type: "spring" written inline drifts from the project's motion. Import a spring from ${tokens}, or add one there.`,
            node,
          });
        }
      },
    };
  },
);
