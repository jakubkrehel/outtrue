import {
  elementName,
  elementOf,
  lastName,
  nameOf,
  type Node,
  some,
  statementsOf,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  classAttribute,
  classStrings,
  constantsOf,
  tokensOf,
  utilityOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  certainClasses,
  expressionOf,
  FIELDS,
  holders,
  isHost,
  isOn,
  keyOf,
  MOTION,
  tagOf,
  writtenClasses,
} from "../lib/elements.ts";
import { sourceOf } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const DRAG_CURSOR = /^cursor-(?:grab|grabbing|move|(?:[a-z]+-)?resize)$/;

const SCROLLS = /^overflow-(?:[xy]-)?(?:auto|scroll)$/;

const RESTRICTS = /^touch-(?:none|pan-.+|pinch-zoom|\[.+\])$/;

const STYLESHEET = /\.(?:css|less|sass|scss|styl)(?:\?.*)?$/;

const BLOCKS = new Set(["preventDefault", "stopPropagation"]);

const FUNCTION_TYPES = new Set([
  "ArrowFunctionExpression",
  "FunctionExpression",
]);

const GESTURES = {
  onPointerMove: {
    ends: ["onPointerCancel", "onPointerLeave", "onPointerUp"],
    start: "onPointerDown",
  },
  onTouchMove: { ends: ["onTouchCancel", "onTouchEnd"], start: "onTouchStart" },
};

function styleKeys(opening: Node): (string | null)[] {
  const style = attributeOf(opening, "style");
  const styled = expressionOf(style);
  if (style === undefined) {
    return [];
  }
  return styled?.type === "ObjectExpression"
    ? (styled.properties ?? []).map(keyOf)
    : [null];
}

function functionOf(handler: Node | undefined): Node | undefined {
  if (FUNCTION_TYPES.has(handler?.type ?? "")) {
    return handler;
  }
  const name = handler?.type === "Identifier" ? nameOf(handler) : null;
  if (!name) {
    return undefined;
  }
  for (let scope = handler?.parent; scope; scope = scope.parent) {
    const statements =
      scope.type === "BlockStatement" || scope.type === "Program"
        ? statementsOf(scope)
        : [];
    for (const statement of statements) {
      if (
        statement.type === "FunctionDeclaration" &&
        nameOf(statement.id) === name
      ) {
        return statement;
      }
      for (const { id, init } of statement.type === "VariableDeclaration"
        ? (statement.declarations ?? [])
        : []) {
        const held =
          init?.type === "CallExpression" &&
          lastName(init.callee) === "useCallback"
            ? init.arguments?.[0]
            : init;
        if (nameOf(id) === name && FUNCTION_TYPES.has(held?.type ?? "")) {
          return held;
        }
      }
    }
  }
  return undefined;
}

function onlyBlocks(handler: Node) {
  const statements = statementsOf(handler);
  return (
    statements.length > 0 &&
    statements.every((statement) => {
      const call =
        statement.type === "ExpressionStatement"
          ? statement.expression
          : statement;
      return (
        call?.type === "CallExpression" &&
        BLOCKS.has(lastName(call.callee) ?? "")
      );
    })
  );
}

function looseClasses(opening: Node) {
  return classStrings(
    valueNode(classAttribute(opening)),
    constantsOf(opening),
  ).flatMap(({ text }) => tokensOf(text));
}

export const touchActionOnDrag = ratcheted(
  { elements: list(MOTION), functions: list(CLASS_FUNCTIONS) },
  ({ options: { elements, functions }, report, source }): Visitor => {
    let styled = false;
    return {
      Program(program: Node) {
        styled = (program.body ?? []).some(
          (statement) =>
            statement.type === "ImportDeclaration" &&
            STYLESHEET.test(sourceOf(statement) ?? ""),
        );
      },
      JSXOpeningElement(node: Node) {
        const has = (name: string) => attributeOf(node, name) !== undefined;
        const handlerText = (name: string) => {
          const value = valueNode(attributeOf(node, name));
          return value ? source.getText(value) : name;
        };
        const same = (name: string, other: string) =>
          has(other) && handlerText(other) === handlerText(name);
        const follows = (name: keyof typeof GESTURES) => {
          const { ends, start } = GESTURES[name];
          if (!has(name) || ends.some((end) => same(name, end))) {
            return has(name) && same(name, start);
          }
          const handler = functionOf(expressionOf(attributeOf(node, name)));
          const ending = new Set(
            ends.flatMap((end) => {
              const held = expressionOf(attributeOf(node, end));
              return held && !FUNCTION_TYPES.has(held.type)
                ? [source.getText(held)]
                : [];
            }),
          );
          return !(
            handler &&
            (onlyBlocks(handler) ||
              some(
                handler,
                (call) =>
                  call.type === "CallExpression" &&
                  call.callee !== undefined &&
                  ending.has(source.getText(call.callee)),
              ))
          );
        };
        const classes = writtenClasses(node, functions);
        const utilities = (classes ?? []).map(utilityOf);
        if (
          styled ||
          !classes ||
          !isHost(node, elements) ||
          FIELDS.has(tagOf(node) ?? "") ||
          has("drag") ||
          has("pinch") ||
          (certainClasses(node, functions)?.includes("pointer-events-none") &&
            !utilities.includes("pointer-events-auto"))
        ) {
          return;
        }
        const pressed = has("onPointerDown") || has("onTouchStart");
        let handler = "";
        if (follows("onTouchMove")) {
          handler = "onTouchMove";
        } else if (has("onPointerDown") && follows("onPointerMove")) {
          handler = "onPointerMove";
        } else if (has("onPan") || has("onPanStart")) {
          handler = has("onPan") ? "onPan" : "onPanStart";
        } else if (
          pressed &&
          utilities.some((utility) => DRAG_CURSOR.test(utility))
        ) {
          handler = has("onPointerDown") ? "onPointerDown" : "onTouchStart";
        }
        if (
          !handler ||
          styleKeys(node).some(
            (key) => key === null || key === "touchAction",
          ) ||
          utilities.some(
            (utility) => utility.startsWith("touch-") || SCROLLS.test(utility),
          ) ||
          holders(node).some(
            (holder) =>
              isOn(attributeOf(holder, "drag")) ||
              isOn(attributeOf(holder, "pinch")) ||
              styleKeys(holder).includes("touchAction") ||
              looseClasses(holder).some((token) =>
                RESTRICTS.test(utilityOf(token)),
              ),
          )
        ) {
          return;
        }
        report({
          message: `<${elementName(elementOf(node))}> follows a drag with ${handler} and sets no touch-action, so a touch scrolls the page instead. Add touch-none, or touch-pan-y to keep vertical scrolling.`,
          node,
        });
      },
    };
  },
);
