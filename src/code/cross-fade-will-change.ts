import {
  attributeName,
  elementName,
  elementOf,
  type Node,
  rootOf,
} from "../lib/ast.ts";
import {
  classAttribute,
  CLASS_FUNCTIONS,
  moduleConstants,
  utilityOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  childElements,
  expressionOf,
  keyOf,
  writtenClasses,
} from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const TARGETS = ["initial", "animate", "exit"];

const PASSED_THROUGH = new Set([
  "ConditionalExpression",
  "JSXExpressionContainer",
  "JSXFragment",
  "LogicalExpression",
]);

function holderOf(element: Node) {
  let holder = element.parent;
  while (holder && PASSED_THROUGH.has(holder.type)) {
    holder = holder.parent;
  }
  return holder?.type === "JSXElement" ? holder.openingElement : undefined;
}

function scales(opening: Node) {
  return TARGETS.some((name) => {
    const target = expressionOf(attributeOf(opening, name));
    return (
      target?.type === "ObjectExpression" &&
      (target.properties ?? []).some((property) => keyOf(property) === "scale")
    );
  });
}

export const crossFadeWillChange = ratcheted<{
  elements?: string[];
  functions?: string[];
  icons?: string;
  props?: string[];
}>(
  {
    elements: { items: { type: "string" }, type: "array" },
    functions: { items: { type: "string" }, type: "array" },
    icons: { type: "string" },
    props: { items: { type: "string" }, type: "array" },
  },
  (
    _file,
    {
      elements = ["motion", "m"],
      functions = CLASS_FUNCTIONS,
      icons = "^Icon|Icon$",
      props = [],
    },
    report,
  ): Visitor => {
    const icon = new RegExp(icons);
    let constants = new Map<string, Node>();
    const promoted = (opening: Node, styled = true) => {
      const classes = writtenClasses(opening, constants, functions);
      return (
        classes === null ||
        !(styled || classAttribute(opening)) ||
        classes.some((token) =>
          /^will-change-(?:transform$|\[.*transform)/.test(utilityOf(token)),
        )
      );
    };
    const isIcon = (opening: Node | undefined) =>
      opening !== undefined && icon.test(elementName(elementOf(opening)));
    return {
      JSXAttribute(node: Node) {
        const passed = expressionOf(node)?.openingElement;
        if (
          passed &&
          props.includes(attributeName(node) ?? "") &&
          isIcon(passed) &&
          !promoted(passed, false)
        ) {
          report({
            message: `<${elementName(elementOf(passed))}> is swapped through ${attributeName(node)} without will-change-transform, so it shifts by a pixel as it scales. Add will-change-transform to its className.`,
            node: passed,
          });
        }
      },
      JSXElement(node: Node) {
        const opening = node.openingElement;
        const holder = holderOf(node);
        const children = childElements(node);
        const [child] = children ?? [];
        const swapped = child?.openingElement;
        if (
          !opening ||
          !swapped ||
          children?.length !== 1 ||
          !elements.includes(rootOf(elementOf(opening)) ?? "") ||
          !attributeOf(opening, "key") ||
          elementName(elementOf(holder ?? node)) !== "AnimatePresence" ||
          !scales(opening) ||
          !isIcon(swapped)
        ) {
          return;
        }
        const name = elementName(elementOf(swapped));
        if (!promoted(opening)) {
          report({
            message: `<${elementName(elementOf(opening))}> scales <${name}> in and out without will-change-transform, so the icon shifts by a pixel as it scales. Add will-change-transform to its className.`,
            node: opening,
          });
        }
        if (!promoted(swapped, false)) {
          report({
            message: `<${name}> cross-fades inside <AnimatePresence> without will-change-transform, so it shifts by a pixel as it scales. Add will-change-transform to its className.`,
            node: swapped,
          });
        }
      },
      Program(program: Node) {
        constants = moduleConstants(program);
      },
    };
  },
);
