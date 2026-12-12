import {
  attributeName,
  elementName,
  elementOf,
  nameOf,
  type Node,
  rootOf,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  classAttribute,
  constantsOf,
  utilityOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  childElements,
  expressionOf,
  keyOf,
  MOTION,
  writtenClasses,
} from "../lib/elements.ts";
import { list, string } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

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
    const written = expressionOf(attributeOf(opening, name));
    let target =
      written?.type === "Identifier"
        ? constantsOf(opening).get(nameOf(written) ?? "")
        : written;
    while (
      target?.type === "TSAsExpression" ||
      target?.type === "TSSatisfiesExpression"
    ) {
      target = target.expression;
    }
    return (
      target?.type === "ObjectExpression" &&
      (target.properties ?? []).some((property) => keyOf(property) === "scale")
    );
  });
}

function willChange(opening: Node) {
  const style = expressionOf(attributeOf(opening, "style"));
  if (!style) {
    return false;
  }
  return (
    style.type !== "ObjectExpression" ||
    (style.properties ?? []).some((property) => {
      if (property.type !== "Property") {
        return true;
      }
      const value = valueNode(property);
      return (
        keyOf(property) === "willChange" &&
        !(
          value?.type === "Literal" &&
          typeof value.value === "string" &&
          !value.value.includes("transform")
        )
      );
    })
  );
}

export const crossFadeWillChange = ratcheted(
  {
    elements: list(MOTION),
    functions: list(CLASS_FUNCTIONS),
    icons: string("^Icon|Icon$"),
    props: list([]),
  },
  ({ options: { elements, functions, icons, props }, report }): Visitor => {
    const icon = new RegExp(icons);
    const promoted = (opening: Node, styled = true) => {
      const classes = writtenClasses(opening, functions);
      return (
        classes === null ||
        !(styled || classAttribute(opening)) ||
        willChange(opening) ||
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
    };
  },
);
