import { CLASS_ATTRIBUTES, nameOf, type Node, valueNode } from "../lib/ast.ts";
import { isUnder } from "../lib/paths.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const FUNCTIONS = [
  "ArrowFunctionExpression",
  "FunctionDeclaration",
  "FunctionExpression",
];

function isPatternProperty(node: Node | undefined) {
  return node?.type === "Property" && node.parent?.type === "ObjectPattern";
}

export const classNamePassthrough = ratcheted<{ primitives: string[] }>(
  {},
  (file, { primitives }, report): Visitor => {
    if (!isUnder(file, primitives)) {
      return {};
    }
    const open: {
      node: Node;
      seen: Set<string>;
      taken: { local: string; prop: string }[];
    }[] = [];
    const enter = (node: Node) => {
      open.push({ node, seen: new Set(), taken: [] });
    };
    const exit = (node: Node) => {
      const frame = open.pop();
      if (frame?.node !== node) {
        return;
      }
      for (const { local, prop } of frame.taken) {
        if (!(frame.seen.has(prop) || frame.seen.has(local))) {
          report({
            message: `${prop} is taken from the props and never reaches an element, so placing this component from outside does nothing. Merge it into the root element's classes.`,
            node,
          });
        }
      }
    };
    return {
      ...Object.fromEntries(
        FUNCTIONS.flatMap((type) => [
          [type, enter],
          [`${type}:exit`, exit],
        ]),
      ),
      Identifier(node: Node) {
        const name = nameOf(node) ?? "";
        const { parent } = node;
        if (parent?.type === "TSPropertySignature") {
          return;
        }
        const binds =
          isPatternProperty(parent) ||
          (parent?.type === "AssignmentPattern" &&
            parent.left === node &&
            isPatternProperty(parent.parent));
        if (CLASS_ATTRIBUTES.has(name) && isPatternProperty(parent)) {
          const frame = open.at(-1);
          const target = valueNode(parent);
          const local = nameOf(
            target?.type === "AssignmentPattern" ? target.left : target,
          );
          if (frame && parent?.key === node) {
            frame.taken.push({ local: local ?? name, prop: name });
          }
          return;
        }
        if (binds) {
          return;
        }
        for (const frame of open) {
          frame.seen.add(name);
        }
      },
    };
  },
  { primitives: "design-system" },
);
