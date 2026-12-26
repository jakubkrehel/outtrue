import {
  attributeName,
  elementName,
  elementOf,
  nameOf,
  type Node,
  rootOf,
  type Visitor,
} from "../lib/ast.ts";
import { attributeOf, describe, expressionOf, isOn } from "../lib/elements.ts";
import { isFrom, sourceOf } from "../lib/imports.ts";
import { list, option } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const SETS = ["domAnimation", "domLayout", "domMax"];

const NEEDS = new Map([
  ["drag", "domMax"],
  ["layout", "domLayout"],
  ["layoutId", "domLayout"],
  ["onPan", "domMax"],
  ["onPanEnd", "domMax"],
  ["onPanSessionStart", "domMax"],
  ["onPanStart", "domMax"],
]);

export const lazyMotionFeatures = ratcheted(
  {
    elements: list(["m"]),
    features: option<string>({ enum: SETS, type: "string" })(),
  },
  ({ options: { elements, features }, report }): Visitor => {
    const imported = new Map<string, string>();
    const loaders: string[] = [];
    const props: Node[] = [];
    return {
      ImportDeclaration(node: Node) {
        if (!isFrom(sourceOf(node) ?? "", ["motion", "framer-motion"])) {
          return;
        }
        for (const specifier of node.specifiers ?? []) {
          const name = nameOf(specifier.imported) ?? "";
          const local = nameOf(specifier.local);
          if (SETS.includes(name) && local) {
            imported.set(local, name);
          }
        }
      },
      JSXAttribute(node: Node) {
        const element = node.parent && elementOf(node.parent);
        if (
          element?.type === "JSXMemberExpression" &&
          elements.includes(rootOf(element) ?? "") &&
          NEEDS.has(attributeName(node) ?? "") &&
          isOn(node)
        ) {
          props.push(node);
        }
      },
      JSXOpeningElement(node: Node) {
        if (elementName(elementOf(node)) === "LazyMotion") {
          loaders.push(
            nameOf(expressionOf(attributeOf(node, "features"))) ?? "",
          );
        }
      },
      "Program:exit"() {
        const sets = new Set([features, ...imported.values()]);
        const loaded = SETS.findLast((set) => sets.has(set));
        if (!loaded || loaders.some((loader) => !imported.has(loader))) {
          return;
        }
        for (const node of props) {
          const name = attributeName(node) ?? "";
          const needed = NEEDS.get(name);
          if (needed && SETS.indexOf(loaded) < SETS.indexOf(needed)) {
            report({
              message: `${name} on ${describe(node.parent ?? node)} needs ${needed}, and LazyMotion loads ${loaded} here, so it does nothing. Load ${needed}, or remove ${name}.`,
              node,
            });
          }
        }
      },
    };
  },
);
