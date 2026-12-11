import { type Node, valueNode, type Visitor } from "../lib/ast.ts";
import { keyOf } from "../lib/elements.ts";
import { string } from "../lib/options.ts";
import { folderOf, isUnder, SOURCE_FILE } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const springTokens = ratcheted(
  { tokens: string() },
  ({
    file,
    isTest,
    options: { tokens },
    project: { alias },
    report,
  }): Visitor => {
    if (
      !tokens ||
      isTest ||
      isUnder(file.replace(SOURCE_FILE, ""), [
        folderOf(tokens, alias).replace(SOURCE_FILE, ""),
      ])
    ) {
      return {};
    }
    return {
      Property(node: Node) {
        let value = valueNode(node);
        while (
          value?.type === "TSAsExpression" ||
          value?.type === "TSSatisfiesExpression"
        ) {
          value = value.expression;
        }
        if (keyOf(node) === "type" && value?.value === "spring") {
          report({
            message: `type: "spring" written inline drifts from the project's motion. Import a spring from ${tokens}, or add one there.`,
            node,
          });
        }
      },
    };
  },
);
