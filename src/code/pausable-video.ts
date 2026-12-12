import {
  attributeName,
  elementName,
  elementOf,
  lastName,
  nameOf,
  type Node,
  nodesIn,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import {
  attributeOf,
  expressionOf,
  hasSpread,
  holders,
  hostTag,
  isOn,
  tagOf,
  textOf,
} from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

const TOGGLES = new Set([
  "createSignal",
  "useBoolean",
  "useState",
  "useToggle",
]);

const CLOSABLE =
  /Accordion|Collapsible|Dialog|Drawer|HoverCard|Lightbox|Modal|NavigationMenu|Popover|Popup|PreviewCard|Sheet|Tooltip/;

function isTrue(attribute: Node | undefined) {
  const held = expressionOf(attribute);
  return held === undefined || (held.type === "Literal" && held.value === true);
}

function mayPause(opening: Node) {
  return (
    hasSpread(opening) ||
    isOn(attributeOf(opening, "controls")) ||
    (opening.attributes ?? []).some((attribute) => {
      const name = attributeName(attribute);
      return (
        name === null ||
        name === "ref" ||
        name === "id" ||
        name.startsWith("on")
      );
    })
  );
}

function isClosable(opening: Node) {
  const role = textOf(attributeOf(opening, "role"));
  const tag = tagOf(opening);
  const name = elementName(elementOf(opening));
  return (
    tag === "details" ||
    tag === "dialog" ||
    role === "dialog" ||
    role === "alertdialog" ||
    (tag === null && CLOSABLE.test(name) && !name.endsWith("Provider"))
  );
}

function conditionsOf(opening: Node) {
  const tests: Node[] = [];
  let child = opening.parent;
  let holder = child?.parent;
  while (child && holder) {
    const test =
      (holder.type === "ConditionalExpression" && holder.test !== child
        ? holder.test
        : undefined) ??
      (holder.type === "LogicalExpression" && holder.right === child
        ? holder.left
        : undefined);
    const when =
      holder.type === "JSXElement" && holder.openingElement
        ? expressionOf(attributeOf(holder.openingElement, "when"))
        : undefined;
    for (const held of [test, when]) {
      if (held) {
        tests.push(held);
      }
    }
    child = holder;
    holder = holder.parent;
  }
  return tests;
}

function statesOf(pattern: Node | undefined): string[] {
  if (pattern?.type === "ArrayPattern") {
    return statesOf(pattern.elements?.[0] ?? undefined);
  }
  if (pattern?.type === "ObjectPattern") {
    return (pattern.properties ?? []).flatMap((property) =>
      statesOf(valueNode(property)),
    );
  }
  return pattern?.type === "Identifier" ? [nameOf(pattern) ?? ""] : [];
}

export const pausableVideo = ratcheted({}, ({ report }): Visitor => {
  const toggles = new Set<string>();
  const videos: Node[] = [];
  return {
    JSXOpeningElement(node: Node) {
      const autoPlay =
        attributeOf(node, "autoPlay") ?? attributeOf(node, "autoplay");
      const loop = attributeOf(node, "loop");
      if (
        hostTag(node) === "video" &&
        autoPlay &&
        loop &&
        isTrue(autoPlay) &&
        isTrue(loop) &&
        !mayPause(node) &&
        !holders(node).some(isClosable)
      ) {
        videos.push(node);
      }
    },
    "Program:exit"() {
      for (const video of videos) {
        const shownByToggle = conditionsOf(video).some((test) =>
          nodesIn(test).some(
            (node) =>
              node.type === "Identifier" && toggles.has(nameOf(node) ?? ""),
          ),
        );
        const autoPlay =
          attributeOf(video, "autoPlay") ?? attributeOf(video, "autoplay");
        if (shownByToggle || !autoPlay) {
          continue;
        }
        const written = `<${elementName(elementOf(video))} ${attributeName(autoPlay) ?? "autoPlay"} loop>`;
        report({
          message: `${written} plays forever with no way to stop it, and WCAG 2.2.2 requires a way to pause motion that runs past 5 seconds. Add controls, or a pause button that calls pause() through a ref.`,
          node: autoPlay,
        });
      }
    },
    VariableDeclarator(node: Node) {
      const callee =
        node.init?.type === "CallExpression" ? node.init.callee : undefined;
      if (TOGGLES.has(lastName(callee) ?? "")) {
        for (const name of statesOf(node.id)) {
          toggles.add(name);
        }
      }
    },
  };
});
