import {
  FUNCTIONS,
  nameOf,
  type Node,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { attributeOf, keyOf, tagOf, textOf } from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

const WRAPPERS = new Set(["TSAsExpression", "TSSatisfiesExpression"]);

function isViewport(object: Node | undefined) {
  let holder = object?.parent;
  while (holder && WRAPPERS.has(holder.type)) {
    holder = holder.parent;
  }
  if (holder?.type === "VariableDeclarator") {
    return nameOf(holder.id) === "viewport";
  }
  if (holder?.type === "Property") {
    return keyOf(holder) === "viewport";
  }
  while (holder && !FUNCTIONS.has(holder.type)) {
    holder = holder.parent;
  }
  return (
    nameOf(holder?.id) === "generateViewport" ||
    nameOf(holder?.parent?.id) === "generateViewport"
  );
}

const FIX =
  "Remove it. If it is there to stop iOS zooming into a focused input, give the input a 16px font size.";

const MAXIMUM = /maximum-scale\s*=\s*([\d.]+)/;

const SCALABLE = /user-scalable\s*=\s*(?:no|0)\b/;

export const noZoomLock = ratcheted({}, ({ report }): Visitor => ({
  JSXOpeningElement(node: Node) {
    const content = textOf(attributeOf(node, "content")) ?? "";
    if (
      tagOf(node) !== "meta" ||
      textOf(attributeOf(node, "name")) !== "viewport"
    ) {
      return;
    }
    const [limit, scale] = MAXIMUM.exec(content) ?? [];
    const [locked] = SCALABLE.exec(content) ?? [];
    const written = limit && Number(scale) < 2 ? limit : locked;
    if (written) {
      report({
        message: `${written} stops people from zooming the page. ${FIX}`,
        node,
      });
    }
  },
  Property(node: Node) {
    const key = keyOf(node);
    const value = valueNode(node)?.value;
    const locks =
      (key === "maximumScale" && typeof value === "number" && value < 2) ||
      (key === "userScalable" &&
        (value === false || value === "no" || value === 0));
    if (locks && isViewport(node.parent)) {
      report({
        message: `${key}: ${JSON.stringify(value)} stops people from zooming the page. ${FIX}`,
        node,
      });
    }
  },
}));
