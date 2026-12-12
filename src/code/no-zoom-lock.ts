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

const MAXIMUM = /maximum-scale\s*=\s*([\d.]+)/i;

const SCALABLE = /user-scalable\s*=\s*(?:no|false|0)\b/i;

function stops(written: string[], scale: number) {
  const both = written.length > 1;
  const past = scale > 1 ? ` past ${Math.round(scale * 100)}%` : "";
  return `${written.join(" and ")} ${both ? "stop" : "stops"} people from zooming the page${past}. ${both ? "Remove them. If they are" : "Remove it. If it is"} there to stop iOS zooming into a focused input, give the input a 16px font size.`;
}

export const noZoomLock = ratcheted({}, ({ report, source }): Visitor => ({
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
    const capped = limit !== undefined && Number(scale) < 2 ? limit : undefined;
    const written = [capped, locked].filter((part) => part !== undefined);
    if (written.length > 0) {
      report({
        message: stops(written, capped && !locked ? Number(scale) : 0),
        node,
      });
    }
  },
  Property(node: Node) {
    const key = keyOf(node);
    const held = valueNode(node);
    const value = held?.value;
    const locks =
      (key === "maximumScale" && typeof value === "number" && value < 2) ||
      (key === "userScalable" &&
        (value === false || value === "no" || value === 0));
    if (locks && held && isViewport(node.parent)) {
      report({
        message: stops(
          [`${key}: ${source.getText(held)}`],
          key === "maximumScale" ? Number(value) : 0,
        ),
        node,
      });
    }
  },
}));
