import {
  CLASS_ATTRIBUTES,
  FUNCTIONS,
  nameOf,
  stringOf,
  type Node,
  unwrapped,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { folders } from "../lib/options.ts";
import { isUnder } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

function isPatternProperty(node: Node | undefined) {
  return node?.type === "Property" && node.parent?.type === "ObjectPattern";
}

function sourceName(node: Node | undefined): string | null {
  const bare = unwrapped(node);
  if (bare?.type === "ThisExpression") {
    return "this";
  }
  if (bare?.type === "MemberExpression" && !bare.computed) {
    const object = sourceName(bare.object);
    const property = nameOf(bare.property);
    return object && property ? `${object}.${property}` : null;
  }
  return nameOf(bare);
}

function spreadSources(argument: Node | undefined): (string | null)[] {
  const bare = unwrapped(argument);
  if (bare?.type === "CallExpression") {
    return (bare.arguments ?? []).flatMap(spreadSources);
  }
  if (bare?.type === "ObjectExpression") {
    return (bare.properties ?? [])
      .filter((property) => property.type === "SpreadElement")
      .flatMap((property) => spreadSources(property.argument));
  }
  return [sourceName(bare)];
}

export const classNamePassthrough = ratcheted(
  { primitives: folders("design-system") },
  ({ file, options: { primitives }, report }): Visitor => {
    if (!isUnder(file, primitives)) {
      return {};
    }
    const open: {
      node: Node;
      renders: boolean;
      seen: Set<string>;
      spread: Set<string>;
      taken: { local: string; prop: string; source: string | null }[];
    }[] = [];
    const enter = (node: Node) => {
      open.push({
        node,
        renders: false,
        seen: new Set(),
        spread: new Set(),
        taken: [],
      });
    };
    const exit = (node: Node) => {
      const frame = open.pop();
      if (frame?.node !== node || !frame.renders) {
        return;
      }
      for (const { local, prop, source } of frame.taken) {
        if (!(
          frame.seen.has(prop) ||
          frame.seen.has(local) ||
          (source !== null && frame.spread.has(source))
        )) {
          report({
            message: `${prop} is taken from the props and never reaches an element, so placing this component from outside does nothing. Merge it into the root element's classes.`,
            node,
          });
        }
      }
    };
    const renders = () => {
      for (const frame of open) {
        frame.renders = true;
      }
    };
    return {
      ...Object.fromEntries(
        [...FUNCTIONS].flatMap((type) => [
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
          const declarator = parent?.parent?.parent;
          if (frame && parent?.key === node) {
            frame.taken.push({
              local: local ?? name,
              prop: name,
              source:
                declarator?.type === "VariableDeclarator"
                  ? sourceName(declarator.init)
                  : null,
            });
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
      MemberExpression(node: Node) {
        const key = node.computed && stringOf(node.property);
        if (key && CLASS_ATTRIBUTES.has(key)) {
          for (const frame of open) frame.seen.add(key);
        }
      },
      JSXElement: renders,
      JSXFragment: renders,
      JSXSpreadAttribute(node: Node) {
        for (const spread of spreadSources(node.argument)) {
          if (spread) {
            for (const frame of open) {
              frame.spread.add(spread);
            }
          }
        }
      },
    };
  },
);
