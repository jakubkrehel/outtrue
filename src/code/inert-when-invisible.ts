import { join } from "node:path";

import {
  elementOf,
  nameOf,
  type Node,
  unwrapped,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import {
  classAttribute,
  classStrings,
  constantsOf,
  tokensOf,
  utilityOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  describe,
  expressionOf,
  FIELDS,
  hasSpread,
  holders,
  keyOf,
  textOf,
  styleSets,
  tagOf,
} from "../lib/elements.ts";
import { isMotionMember } from "../lib/motion.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { packageVersion } from "../lib/tailwind.ts";

const NOUNS = new Map([
  ["a", "a link"],
  ["button", "a button"],
  ["input", "a field"],
  ["select", "a field"],
  ["textarea", "a field"],
]);

const HANDLED = [
  "aria-hidden",
  "disabled",
  "hidden",
  "inert",
  "onFocus",
  "onFocusCapture",
  "tabIndex",
  "whileFocus",
];

const HOLDING = ["aria-hidden", "hidden", "inert", "onFocus", "onFocusCapture"];

const SHOWN = new Set(["display", "visibility"]);

const HIDING = new Set(["hidden", "invisible", "sr-only"]);

const OWN = new Set([...HIDING, "peer"]);

const HOVERS = [
  "onHoverStart",
  "onMouseEnter",
  "onMouseOver",
  "onPointerEnter",
  "onPointerOver",
];

const GESTURES = ["whileDrag", "whileInView", "whileTap"];

interface Fade {
  test?: Node;
  when?: boolean;
}

function isZero(node: Node | undefined) {
  return node?.type === "Literal" && node.value === 0;
}

function propertyOf(target: Node | undefined, name: string) {
  return (target?.properties ?? []).find(
    (property) => keyOf(property) === name,
  );
}

function showsOtherwise(target: Node | undefined): boolean {
  return (target?.properties ?? []).some((property) => {
    const key = keyOf(property);
    return (
      key === null ||
      SHOWN.has(key) ||
      (key === "transitionEnd" && showsOtherwise(valueNode(property)))
    );
  });
}

function fadeIn(target: Node | undefined): Fade | null {
  const opacity = unwrapped(valueNode(propertyOf(target, "opacity")));
  if (isZero(opacity)) {
    return {};
  }
  if (opacity?.type !== "ConditionalExpression") {
    return null;
  }
  const hidden = [isZero(opacity.consequent), isZero(opacity.alternate)];
  if (hidden.every(Boolean)) {
    return {};
  }
  return hidden.some(Boolean) && opacity.test
    ? { test: opacity.test, when: hidden[0] === true }
    : null;
}

function fadeOf(animate: Node | undefined): Fade | null {
  const held = unwrapped(animate);
  if (held?.type === "ObjectExpression") {
    return showsOtherwise(held) ? null : fadeIn(held);
  }
  if (held?.type !== "ConditionalExpression") {
    return null;
  }
  const sides = [unwrapped(held.consequent), unwrapped(held.alternate)];
  if (
    sides.some(
      (side) => side?.type !== "ObjectExpression" || showsOtherwise(side),
    )
  ) {
    return null;
  }
  const hidden = sides.map((side) => {
    const fade = fadeIn(side);
    return fade !== null && fade.test === undefined;
  });
  if (hidden.every(Boolean)) {
    return {};
  }
  return hidden.some(Boolean) && held.test
    ? { test: held.test, when: hidden[0] === true }
    : null;
}

function hidesByClass(opening: Node, classes = HIDING) {
  const value = valueNode(classAttribute(opening));
  return classStrings(value, value ? constantsOf(value) : undefined).some(
    ({ text }) =>
      tokensOf(text).some((token) =>
        classes.has(utilityOf(token).split("/")[0] ?? ""),
      ),
  );
}

function setsOpacity(attribute: Node | undefined) {
  const held = unwrapped(expressionOf(attribute));
  return (
    attribute !== undefined &&
    (held?.type !== "ObjectExpression" ||
      (held.properties ?? []).some((property) => {
        const key = keyOf(property);
        return key === null || key === "opacity";
      }))
  );
}

function isHandled(opening: Node) {
  return (
    hasSpread(opening) ||
    HANDLED.some((name) => attributeOf(opening, name)) ||
    GESTURES.some((name) => setsOpacity(attributeOf(opening, name))) ||
    hidesByClass(opening, OWN) ||
    styleSets(opening, SHOWN) ||
    holders(opening).some(
      (holder) =>
        HOLDING.some((name) => attributeOf(holder, name)) ||
        (tagOf(holder) === "fieldset" && attributeOf(holder, "disabled")) ||
        hidesByClass(holder),
    )
  );
}

function isHoverReveal(opening: Node, test: string) {
  return (
    /hover/i.test(test) ||
    setsOpacity(attributeOf(opening, "whileHover")) ||
    HOVERS.some((name) => attributeOf(opening, name)) ||
    holders(opening).some((holder) =>
      [...HOVERS, "whileHover"].some((name) => attributeOf(holder, name)),
    )
  );
}

function reusable(test: Node | undefined): boolean {
  switch (test?.type) {
    case "Identifier":
    case "Literal":
    case undefined:
      return true;
    case "UnaryExpression":
      return test.operator === "!" && reusable(test.argument);
    case "LogicalExpression":
      return reusable(test.left) && reusable(test.right);
    default:
      return false;
  }
}

function focusAttribute(
  tag: string | null,
  modern: boolean,
  condition: string | null,
) {
  if (!modern && tag !== "button") {
    return `inert={${condition === null ? '""' : `${condition} ? "" : undefined`}}`;
  }
  const name = modern ? "inert" : "disabled";
  return condition === null ? name : `${name}={${condition}}`;
}

function negated(test: Node, text: (node: Node) => string) {
  if (test.type === "UnaryExpression" && test.operator === "!") {
    return test.argument ? text(test.argument) : `!(${text(test)})`;
  }
  return /^(?:Identifier|MemberExpression|CallExpression)$/.test(test.type)
    ? `!${text(test)}`
    : `!(${text(test)})`;
}

export const inertWhenInvisible = ratcheted(
  {},
  ({ file, project: { root }, report, source }): Visitor => {
    let major: [number | undefined] | undefined;
    const text = (held: Node) => source.getText(held);
    return {
      JSXOpeningElement(node: Node) {
        const element = elementOf(node);
        const tag = nameOf(element?.property);
        const animate = attributeOf(node, "animate");
        const noun = NOUNS.get(tag ?? "");
        const type = tag === "input" && attributeOf(node, "type");
        if (
          !isMotionMember(node) ||
          !noun ||
          !animate ||
          (tag === "a" && textOf(attributeOf(node, "href")) === null) ||
          (type && [undefined, "hidden"].includes(textOf(type)?.toLowerCase()))
        ) {
          return;
        }
        const fade = fadeOf(expressionOf(animate));
        if (!fade || isHandled(node)) {
          return;
        }
        const safe = reusable(fade.test);
        const condition =
          fade.test === undefined
            ? null
            : fade.when
              ? text(fade.test)
              : negated(fade.test, text);
        major ??= [packageVersion(join(root, file), "react")?.[0]];
        const modern = (major[0] ?? 19) >= 19;
        const field = FIELDS.has(tag ?? "");
        const attribute = focusAttribute(tag, modern, condition);
        const when =
          fade.test === undefined
            ? "sits at opacity 0"
            : `fades to opacity 0 when ${text(fade.test)} is ${fade.when ? "true" : "false"}`;
        const end = animate.range?.[1];
        const hover = isHoverReveal(
          node,
          fade.test === undefined ? "" : text(fade.test),
        );
        const remedy = hover
          ? "Show it on focus as well, with whileFocus={{ opacity: 1 }}"
          : safe
            ? `Add ${attribute}`
            : `Store the condition in a boolean and use it for both opacity and ${modern || tag !== "button" ? "inert" : "disabled"}`;
        report({
          fix:
            field ||
            !safe ||
            hover ||
            end === undefined ||
            major[0] === undefined
              ? undefined
              : (fixer) => fixer.replaceTextRange([end, end], ` ${attribute}`),
          message: `${describe(node)} ${when} but stays in the tab order, so keyboard focus can land on ${noun} nobody sees. ${remedy}.`,
          node,
        });
      },
    };
  },
);
