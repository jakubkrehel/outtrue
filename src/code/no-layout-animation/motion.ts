import {
  elementOf,
  nameOf,
  type Node,
  unwrapped,
  valueNode,
} from "../../lib/ast.ts";
import { constantOf, objectOf } from "../../lib/bindings.ts";
import {
  attributeOf,
  describe,
  expressionOf,
  keyOf,
} from "../../lib/elements.ts";
import { isMotionMember } from "../../lib/motion.ts";
import { literalText, motionTargets } from "../../lib/motion-targets.ts";
import { sentence } from "../../lib/messages.ts";
import type { Context } from "../../lib/ratchet.ts";

const TARGETS = [
  "animate",
  "exit",
  "whileDrag",
  "whileFocus",
  "whileHover",
  "whileInView",
  "whileTap",
];

function advise(advice: string, keys: string[]) {
  return keys.map((key): [string, string] => [key, advice]);
}

const MOTION_KEYS = new Map([
  ...advise(
    "Animate scaleX or clipPath instead, or set the size in className and add the layout prop.",
    [
      "width",
      "minWidth",
      "maxWidth",
      "inlineSize",
      "minInlineSize",
      "maxInlineSize",
    ],
  ),
  ...advise("Animate height to a measured value instead.", [
    "maxHeight",
    "minHeight",
    "maxBlockSize",
    "minBlockSize",
  ]),
  ...advise("Animate x instead.", [
    "left",
    "right",
    "insetInline",
    "insetInlineStart",
    "insetInlineEnd",
    "marginLeft",
    "marginRight",
    "marginInline",
    "marginInlineStart",
    "marginInlineEnd",
  ]),
  ...advise("Animate y instead.", [
    "top",
    "bottom",
    "insetBlock",
    "insetBlockStart",
    "insetBlockEnd",
    "marginTop",
    "marginBottom",
    "marginBlock",
    "marginBlockStart",
    "marginBlockEnd",
  ]),
  ...advise("Animate x and y instead.", ["inset", "margin"]),
  ...advise("Set the padding in className and add the layout prop instead.", [
    "padding",
    "paddingTop",
    "paddingRight",
    "paddingBottom",
    "paddingLeft",
    "paddingInline",
    "paddingInlineStart",
    "paddingInlineEnd",
    "paddingBlock",
    "paddingBlockStart",
    "paddingBlockEnd",
  ]),
  ...advise("Set the gap in className and add the layout prop instead.", [
    "gap",
    "rowGap",
    "columnGap",
  ]),
]);

const BLOCK_SPACING = /^(?:margin|padding)(?:Top|Bottom|Block(?:Start|End)?)?$/;

const SVG_PARTS =
  /^(?:circle|clipPath|defs|ellipse|fe[A-Z]\w*|filter|foreignObject|g|image|line|linearGradient|marker|mask|path|pattern|polygon|polyline|radialGradient|rect|stop|symbol|text|textPath|tspan|use)$/;

function settled(
  node: Node | null | undefined,
  seen = new Set<Node>(),
): number | string | undefined {
  const held = unwrapped(node);
  switch (held?.type) {
    case "Literal": {
      return typeof held.value === "number" || typeof held.value === "string"
        ? held.value
        : undefined;
    }
    case "TemplateLiteral": {
      return literalText(held) ?? undefined;
    }
    case "UnaryExpression": {
      const inner = settled(held.argument, seen);
      return held.operator === "-" && typeof inner === "number"
        ? -inner
        : undefined;
    }
    case "Identifier": {
      return seen.has(held)
        ? undefined
        : settled(constantOf(held), new Set(seen).add(held));
    }
    default: {
      return undefined;
    }
  }
}

function literalish(
  node: Node | null | undefined,
  seen = new Set<Node>(),
): boolean {
  const held = unwrapped(node);
  if (settled(held) !== undefined) {
    return true;
  }
  switch (held?.type) {
    case "ConditionalExpression": {
      return (
        literalish(held.consequent, seen) && literalish(held.alternate, seen)
      );
    }
    case "ArrayExpression": {
      const frames = (held.elements ?? []).filter(
        (element) =>
          !(
            element === null ||
            (element.type === "Literal" && element.value === null)
          ),
      );
      return (
        frames.length > 0 && frames.every((frame) => literalish(frame, seen))
      );
    }
    case "Identifier": {
      return (
        !seen.has(held) && literalish(constantOf(held), new Set(seen).add(held))
      );
    }
    default: {
      return false;
    }
  }
}

function isSteady(values: Node[]) {
  const written = values.map((value) => settled(value));
  return (
    written.every((value) => value !== undefined) && new Set(written).size === 1
  );
}

export function motionCheck(
  report: Context["report"],
  source: Context["sourceCode"],
  isMeasured: (value: string) => boolean,
) {
  const reported = new Set<Node>();
  return (opening: Node) => {
    const element = elementOf(opening);
    if (
      !isMotionMember(opening) ||
      SVG_PARTS.test(nameOf(element?.property) ?? "")
    ) {
      return;
    }
    const variants = objectOf(expressionOf(attributeOf(opening, "variants")));
    const initial = unwrapped(expressionOf(attributeOf(opening, "initial")));
    const skipsMount = initial?.type === "Literal" && initial.value === false;
    const found = new Map<
      string,
      { attributes: string[]; property: Node; values: Node[] }
    >();
    let collapses = false;
    for (const name of TARGETS) {
      const written = expressionOf(attributeOf(opening, name));
      for (const object of motionTargets(written, variants)) {
        for (const property of object?.properties ?? []) {
          const key = keyOf(property);
          const value = valueNode(property);
          collapses ||= key === "height" || key === "blockSize";
          if (
            key === null ||
            !value ||
            !MOTION_KEYS.has(key) ||
            !literalish(value) ||
            isMeasured(source.getText(value))
          ) {
            continue;
          }
          const entry = found.get(key) ?? {
            attributes: [],
            property,
            values: [],
          };
          if (!entry.attributes.includes(name)) {
            entry.attributes.push(name);
          }
          entry.values.push(value);
          found.set(key, entry);
        }
      }
    }
    for (const [key, { attributes, property, values }] of found) {
      if (
        reported.has(property) ||
        (skipsMount &&
          attributes.length === 1 &&
          attributes[0] === "animate" &&
          isSteady(values))
      ) {
        continue;
      }
      reported.add(property);
      const advice =
        collapses && BLOCK_SPACING.test(key)
          ? "Move it into an inner element's padding instead, so only the height animates."
          : (MOTION_KEYS.get(key) ?? "");
      report({
        message: `${sentence(attributes)} ${attributes.length > 1 ? "change" : "changes"} ${key} on ${describe(opening)}, which runs layout on every frame. ${advice}`,
        node: property,
      });
    }
  };
}
