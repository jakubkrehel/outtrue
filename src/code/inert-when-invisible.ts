import { join } from "node:path";

import {
  elementOf,
  nameOf,
  type Node,
  rootOf,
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
  hasSpread,
  holders,
  keyOf,
  MOTION,
  styleSets,
  tagOf,
} from "../lib/elements.ts";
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
        if (
          element?.type !== "JSXMemberExpression" ||
          !MOTION.includes(rootOf(element) ?? "") ||
          !noun ||
          !animate ||
          (tag === "a" && !attributeOf(node, "href"))
        ) {
          return;
        }
        const fade = fadeOf(expressionOf(animate));
        if (!fade || isHandled(node)) {
          return;
        }
        const condition =
          fade.test === undefined
            ? null
            : fade.when
              ? text(fade.test)
              : negated(fade.test, text);
        major ??= [packageVersion(join(root, file), "react")?.[0]];
        const modern = (major[0] ?? 19) >= 19;
        const attribute = modern
          ? condition === null
            ? "inert"
            : `inert={${condition}}`
          : tag === "a"
            ? `inert={${condition === null ? '""' : `${condition} ? "" : undefined`}}`
            : condition === null
              ? "disabled"
              : `disabled={${condition}}`;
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
          : `Add ${attribute}`;
        report({
          fix:
            hover || end === undefined || major[0] === undefined
              ? undefined
              : (fixer) => fixer.replaceTextRange([end, end], ` ${attribute}`),
          message: `${describe(node)} ${when} but stays in the tab order, so keyboard focus can land on ${noun} nobody sees. ${remedy}.`,
          node,
        });
      },
    };
  },
);
