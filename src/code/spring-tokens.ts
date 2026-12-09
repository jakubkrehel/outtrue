import { type Node, valueNode, type Visitor } from "../lib/ast.ts";
import { keyOf } from "../lib/elements.ts";
import { string } from "../lib/options.ts";
import { folderOf, isUnder, SOURCE_FILE } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const springTokens = ratcheted(
  { tokens: string() },
  ({ file, options: { tokens }, project: { alias }, report }): Visitor => {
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
