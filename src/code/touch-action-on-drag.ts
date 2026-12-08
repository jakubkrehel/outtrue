import { elementName, elementOf, type Node } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, moduleConstants, utilityOf } from "../lib/classes.ts";
import {
  attributeOf,
  expressionOf,
  isHost,
  keyOf,
  writtenClasses,
} from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const DRAG_CURSOR = /^cursor-(?:grab|grabbing|move|(?:[a-z]+-)?resize)$/;

export const touchActionOnDrag = ratcheted<{
  elements?: string[];
  functions?: string[];
}>(
  {
    elements: { items: { type: "string" }, type: "array" },
    functions: { items: { type: "string" }, type: "array" },
  },
  (
    _file,
    { elements = ["motion", "m"], functions = CLASS_FUNCTIONS },
    report,
  ): Visitor => {
    let constants = new Map<string, Node>();
    return {
      JSXOpeningElement(node: Node) {
        const has = (name: string) => attributeOf(node, name) !== undefined;
        const classes = writtenClasses(node, constants, functions);
        if (!classes || !isHost(node, elements) || has("drag")) {
          return;
        }
        const utilities = classes.map(utilityOf);
        const pressed = has("onPointerDown") || has("onTouchStart");
        let handler = "";
        if (has("onTouchMove")) {
          handler = "onTouchMove";
        } else if (has("onPointerDown") && has("onPointerMove")) {
          handler = "onPointerMove";
        } else if (has("onPan") || has("onPanStart")) {
          handler = has("onPan") ? "onPan" : "onPanStart";
        } else if (
          pressed &&
          utilities.some((utility) => DRAG_CURSOR.test(utility))
        ) {
          handler = has("onPointerDown") ? "onPointerDown" : "onTouchStart";
        }
        const style = attributeOf(node, "style");
        const styled = expressionOf(style);
        const inline =
          style !== undefined &&
          (styled?.type !== "ObjectExpression" ||
            (styled.properties ?? []).some((property) => {
              const key = keyOf(property);
              return key === null || key === "touchAction";
            }));
        if (
          !handler ||
          inline ||
          utilities.some((utility) => utility.startsWith("touch-"))
        ) {
          return;
        }
        report({
          message: `<${elementName(elementOf(node))}> follows a drag with ${handler} and sets no touch-action, so a touch scrolls the page instead. Add touch-none, or touch-pan-y to keep vertical scrolling.`,
          node,
        });
      },
      Program(program: Node) {
        constants = moduleConstants(program);
      },
    };
  },
);
