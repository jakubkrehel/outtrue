import { nameOf, type Node, valueNode } from "../lib/ast.ts";
import { isUnder } from "../lib/paths.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const FUNCTIONS = [
  "ArrowFunctionExpression",
  "FunctionDeclaration",
  "FunctionExpression",
];

const CLASS_PROPS = new Set(["class", "className"]);

interface Taken {
  local: string;
  prop: string;
  used: boolean;
}

function isPatternProperty(node: Node | undefined) {
  return node?.type === "Property" && node.parent?.type === "ObjectPattern";
}

export const classNamePassthrough = ratcheted<{ primitives: string[] }>(
  {},
  (file, { primitives }, report): Visitor => {
    if (!isUnder(file, primitives)) {
      return {};
    }
    const open: { node: Node; taken: Taken[] }[] = [];
    const enter = (node: Node) => {
      open.push({ node, taken: [] });
    };
    const exit = (node: Node) => {
      const frame = open.pop();
      if (frame?.node !== node) {
        return;
      }
      for (const { prop, used } of frame.taken) {
        if (!used) {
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
        if (CLASS_PROPS.has(name) && isPatternProperty(parent)) {
          const frame = open.at(-1);
          const target = valueNode(parent);
          const local = nameOf(
            target?.type === "AssignmentPattern" ? target.left : target,
          );
          if (frame && parent?.key === node) {
            frame.taken.push({ local: local ?? name, prop: name, used: false });
          }
          return;
        }
        if (binds) {
          return;
        }
        for (const taken of open.flatMap((frame) => frame.taken)) {
          if (name === taken.prop || name === taken.local) {
            taken.used = true;
          }
        }
      },
    };
  },
  { primitives: "design-system" },
);
