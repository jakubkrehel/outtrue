import { nameOf, type Node } from "../lib/ast.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const STYLES: Record<string, string> = {
  toLocaleDateString: "dateStyle",
  toLocaleTimeString: "timeStyle",
};

export const explicitDateLocale = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => ({
    CallExpression(node: Node) {
      const method = nameOf(node.callee?.property) ?? "";
      if (
        node.callee?.type === "MemberExpression" &&
        Object.hasOwn(STYLES, method) &&
        node.arguments?.length === 0
      ) {
        report({
          message: `${method}() with no arguments formats in the locale of whatever runs it, so the server and the browser can print different text. Pass the locale and the options, such as ${method}("en-US", { ${STYLES[method]}: "medium" }).`,
          node,
        });
      }
    },
  }),
);
