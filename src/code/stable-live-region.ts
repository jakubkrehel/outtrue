import {
  elementName,
  elementOf,
  type Node,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import {
  LIVE_ROLES,
  attributeOf,
  holders,
  isHost,
  MOTION,
  textOf,
} from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

function politeRegion(opening: Node) {
  const live = attributeOf(opening, "aria-live");
  const role = textOf(attributeOf(opening, "role"));
  if (
    !isHost(opening, MOTION) ||
    (live ? textOf(live) !== "polite" : role !== "status")
  ) {
    return "";
  }
  return role === "status" ? 'role="status"' : 'aria-live="polite"';
}

function isLive(opening: Node) {
  const live = attributeOf(opening, "aria-live");
  return live
    ? textOf(live) !== "off"
    : LIVE_ROLES.has(textOf(attributeOf(opening, "role")) ?? "");
}

function isBranch(node: Node) {
  const holder = node.parent;
  return (
    holder?.type === "ConditionalExpression" &&
    (holder.consequent === node || holder.alternate === node)
  );
}

function branchesOf(node: Node | undefined): (Node | undefined)[] {
  return node?.type === "ConditionalExpression"
    ? [...branchesOf(node.consequent), ...branchesOf(node.alternate)]
    : [node];
}

export const stableLiveRegion = ratcheted({}, ({ report, source }): Visitor => {
  const keyOf = (opening: Node) => {
    const attribute = attributeOf(opening, "key");
    const literal = textOf(attribute);
    if (literal !== null) return JSON.stringify(literal);
    const key = valueNode(attribute);
    return key ? source.getText(key) : "";
  };
  return {
    JSXElement(node: Node) {
      const opening = node.openingElement;
      const region = opening ? politeRegion(opening) : "";
      if (!opening || !region || holders(opening).some(isLive)) {
        return;
      }
      let top = node;
      while (isBranch(top) && top.parent) {
        top = top.parent;
      }
      const kept =
        top !== node &&
        branchesOf(top).every((branch) => {
          const twin = branch?.openingElement;
          return (
            twin !== undefined &&
            elementName(elementOf(twin)) === elementName(elementOf(opening)) &&
            politeRegion(twin) === region &&
            keyOf(twin) === keyOf(opening)
          );
        });
      const holder = top.parent;
      const mounted =
        (top !== node && !kept) ||
        (holder?.type === "LogicalExpression" &&
          holder.operator === "&&" &&
          holder.right === top);
      if (mounted) {
        report({
          message: `This ${region} region is mounted together with its text, and a polite region is announced reliably only when its text changes after it is already on the page. Render the region always and put the condition inside it.`,
          node: opening,
        });
      }
    },
  };
});
