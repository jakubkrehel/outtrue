import {
  elementOf,
  nameOf,
  type Node,
  rootOf,
  statementsOf,
  stringOf,
  unwrapped,
  valueNode,
} from "../../lib/ast.ts";
import { constantOf } from "../../lib/bindings.ts";
import { utilityOf } from "../../lib/classes.ts";
import {
  attributeOf,
  expressionOf,
  hasSpread,
  holders,
  hostTag,
  isOn,
  styleSets,
  tagOf,
  writtenClasses,
} from "../../lib/elements.ts";
import { pixels } from "../../lib/font-size.ts";
import { staysHidden } from "./measure.ts";
import { partsOf, walkOf } from "./classes.ts";
import {
  type Facts,
  isGroup,
  type Part,
  type Reading,
  testKey,
  truthOf,
  type Written,
} from "./conditions.ts";
import { isPainting, type Model, placedRoles, type Side } from "./theme.ts";

const STYLE_PAINTS = new Set([
  "background",
  "backgroundClip",
  "backgroundColor",
  "backgroundImage",
  "color",
  "filter",
  "mixBlendMode",
  "opacity",
  "WebkitTextFillColor",
]);

const NO_TEXT_TAGS = new Set([
  "audio",
  "br",
  "canvas",
  "embed",
  "hr",
  "iframe",
  "img",
  "object",
  "picture",
  "source",
  "svg",
  "track",
  "video",
]);

const NO_TEXT_INPUTS = new Set([
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
]);

const HEADINGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);

export function isCovered(reading: Reading, element: Node) {
  return (element.children ?? []).some((child) => {
    const tokens =
      child.openingElement &&
      writtenClasses(child.openingElement, reading.written);
    return (
      tokens?.some((token) => token === "absolute" || token === "fixed") &&
      tokens.includes("inset-0") &&
      tokens.some(
        (token) =>
          utilityOf(token).startsWith("bg-") &&
          placedRoles(reading.model, token).base.some(isPainting),
      )
    );
  });
}

function overridesText({ reading, interacting }: Rendering, opening: Node) {
  const tokens = writtenClasses(opening, reading.written);
  return (
    styleSets(opening, FONT_STYLES) ||
    tokens === null ||
    staysHidden(tokens) ||
    tokens.some((token) => {
      const { base, dark, interaction } = placedRoles(reading.model, token);
      return (
        (interacting &&
          (interaction !== null ||
            /(?:^|:)(?:group|peer)-(?:hover|focus|active)/.test(token))) ||
        [...base, ...dark].some((role) => {
          if (role.kind === "size")
            return (pixels(role.value, reading.model.rem) ?? Infinity) >= 18.66;
          if (role.kind === "weight")
            return (
              (WEIGHT_WORDS[role.value ?? ""] ??
                (Number(role.value) || Infinity)) >= 700
            );
          return true;
        })
      );
    })
  );
}

function returned(callback: Node | undefined) {
  const body = unwrapped(callback?.body as Node | undefined);
  if (body?.type !== "BlockStatement") {
    return body;
  }
  return statementsOf(body).find(({ type }) => type === "ReturnStatement")
    ?.argument;
}

interface Rendering {
  facts: Facts;
  interacting?: boolean;
  reading: Reading;
}

function branchOf({ facts, reading }: Rendering, test: Node | undefined) {
  const condition = unwrapped(test);
  if (!condition) {
    return undefined;
  }
  return condition.type === "Literal"
    ? Boolean(condition.value)
    : truthOf(reading, facts, testKey(reading, condition));
}

function expressionRenders(
  rendering: Rendering,
  expression: Node | null | undefined,
  depth: number,
): boolean {
  const inner = unwrapped(expression);
  if (!inner || depth > 6) {
    return false;
  }
  const renders = (held: Node | null | undefined, deeper = depth) =>
    expressionRenders(rendering, held, deeper);
  switch (inner.type) {
    case "JSXElement":
    case "JSXFragment": {
      return childRenders(rendering, inner, depth);
    }
    case "JSXEmptyExpression": {
      return false;
    }
    case "Literal": {
      return typeof inner.value === "string"
        ? inner.value.trim() !== ""
        : typeof inner.value === "number";
    }
    case "LogicalExpression": {
      return inner.operator === "&&"
        ? branchOf(rendering, inner.left) !== false && renders(inner.right)
        : renders(inner.left) || renders(inner.right);
    }
    case "ConditionalExpression": {
      const branch = branchOf(rendering, inner.test);
      return (
        (branch !== false && renders(inner.consequent)) ||
        (branch !== true && renders(inner.alternate))
      );
    }
    case "Identifier": {
      const name = nameOf(inner) ?? "";
      if (/icon/i.test(name) || name === "undefined") {
        return false;
      }
      const constant = unwrapped(constantOf(inner));
      return constant ? renders(constant, depth + 1) : true;
    }
    case "MemberExpression": {
      return !/icon/i.test(nameOf(inner.property) ?? "");
    }
    case "CallExpression": {
      return nameOf(inner.callee?.property) === "map"
        ? renders(returned(inner.arguments?.[0]), depth + 1)
        : true;
    }
    default: {
      return true;
    }
  }
}

function childRenders(
  rendering: Rendering,
  child: Node,
  depth: number,
): boolean {
  switch (child.type) {
    case "JSXText": {
      return (stringOf(child) ?? "").trim() !== "";
    }
    case "JSXExpressionContainer": {
      return expressionRenders(rendering, child.expression, depth);
    }
    case "JSXFragment": {
      return (child.children ?? []).some((each) =>
        childRenders(rendering, each, depth),
      );
    }
    case "JSXElement": {
      const opening = child.openingElement;
      return (
        opening !== undefined &&
        tagOf(opening) !== null &&
        !overridesText(rendering, opening) &&
        rendersText(rendering, child, depth + 1)
      );
    }
    default: {
      return false;
    }
  }
}

export function rendersText(
  rendering: Rendering,
  element: Node,
  depth = 0,
): boolean {
  const opening = element.openingElement;
  if (
    !opening ||
    depth > 6 ||
    isOn(attributeOf(opening, "hidden")) ||
    styleSets(opening, STYLE_PAINTS)
  ) {
    return false;
  }
  const tag = tagOf(opening);
  if (tag !== null && NO_TEXT_TAGS.has(tag)) {
    return false;
  }
  if (tag === "input") {
    const type = expressionOf(attributeOf(opening, "type"));
    return !NO_TEXT_INPUTS.has(
      type?.type === "Literal" ? String(type.value) : "text",
    );
  }
  if (tag === "select" || tag === "textarea") {
    return true;
  }
  const children = element.children ?? [];
  return children.length === 0
    ? hasSpread(opening) && !partPaintsText(rendering.reading, opening)
    : children.some((child) => childRenders(rendering, child, depth));
}

function paintsOwnText(reading: Reading, attribute: Node) {
  const roles = partsOf(walkOf(reading), valueNode(attribute))
    .flatMap((part) =>
      isGroup(part)
        ? part.alternatives.flatMap(({ tokens }) => tokens)
        : [part],
    )
    .flatMap(({ text }) => placedRoles(reading.model, text).base);
  const paints = (side: Side) =>
    roles.some((role) => role.kind === "color" && role.side === side);
  return paints("text") && !paints("bg");
}

function partPaintsText(reading: Reading, opening: Node) {
  const element = elementOf(opening);
  const root = rootOf(element);
  return (
    element?.type === "JSXMemberExpression" &&
    reading.openings.some(
      ([other, attribute]) =>
        other !== opening &&
        rootOf(elementOf(other)) === root &&
        paintsOwnText(reading, attribute),
    )
  );
}

export function forcedOf(reading: Reading, opening: Node) {
  for (const holder of [opening, ...holders(opening)]) {
    const tokens = writtenClasses(holder, reading.written) ?? [];
    const forced = (["dark", "light"] as const).find((appearance) =>
      tokens.includes(appearance),
    );
    if (forced) {
      return forced;
    }
  }
  return null;
}

type Kind = "size" | "weight";

function valuesIn(model: Model, tokens: readonly string[], kind: Kind) {
  const base: (string | null)[] = [];
  const responsive: (string | null)[] = [];
  for (const token of tokens) {
    const placed = placedRoles(model, token);
    for (const role of placed.base) {
      if (role.kind === kind) {
        base.push(role.value);
      }
    }
    for (const role of placed.responsive) {
      if (role.kind === kind) {
        responsive.push(role.value);
      }
    }
  }
  return { base, responsive };
}

const FONT_STYLES = new Set(["font", "fontSize", "fontWeight"]);

function inherited(reading: Reading, opening: Node, kind: Kind) {
  for (const holder of [opening, ...holders(opening)]) {
    if (styleSets(holder, FONT_STYLES)) {
      return [null];
    }
    const tag = tagOf(holder) ?? "";
    const tokens =
      holder === opening ? [] : (writtenClasses(holder, reading.written) ?? []);
    const { base, responsive } = valuesIn(reading.model, tokens, kind);
    if (base.length > 0) {
      return [...base, ...responsive];
    }
    if (HEADINGS.has(tag)) {
      return [null];
    }
  }
  return [kind === "size" ? "1rem" : "400"];
}

function texts(tokens: Written[]) {
  return tokens.map(({ text }) => text);
}

function possible(reading: Reading, parts: Part[], opening: Node, kind: Kind) {
  const fixed = valuesIn(
    reading.model,
    texts(parts.filter((part): part is Written => !isGroup(part))),
    kind,
  );
  const grouped = parts.filter(isGroup).flatMap(({ alternatives }) =>
    alternatives.flatMap(({ tokens }) => {
      const { base, responsive } = valuesIn(reading.model, texts(tokens), kind);
      return [...base, ...responsive];
    }),
  );
  return [
    ...(fixed.base.length > 0 ? fixed.base : inherited(reading, opening, kind)),
    ...fixed.responsive,
    ...grouped,
  ];
}

const WEIGHT_WORDS: Record<string, number> = { bold: 700, bolder: 700 };

function isControlLabel(opening: Node, parts: Part[]) {
  const tag = hostTag(opening);
  const name = nameOf(elementOf(opening)) ?? "";
  const fixed = parts
    .filter((part): part is Written => !isGroup(part))
    .map((part) => part.text);
  const buttonLink =
    (tag === "a" || name === "Link") &&
    isOn(attributeOf(opening, "href")) &&
    fixed.some((token) => /^(?:inline-)?flex$/.test(token)) &&
    fixed.some((token) => /^px?-(?!0$)/.test(token)) &&
    fixed.some((token) => /^rounded(?:-(?!none$)|$)/.test(token));
  if (
    !buttonLink &&
    tag !== "button" &&
    tag !== "label" &&
    tag !== "option" &&
    tag !== "kbd" &&
    !(tag === "span" && fixed.includes("select-none")) &&
    !/(?:Button|Badge|Label)$/.test(name)
  ) {
    return false;
  }
  // An entire paragraph can be clickable too. Count visible literal copy,
  // leaving room for icons and dynamic values alongside a short label.
  const text = (opening.parent?.children ?? [])
    .map(
      (child) =>
        stringOf(
          child.type === "JSXExpressionContainer" ? child.expression : child,
        ) ?? "",
    )
    .join("")
    .trim()
    .replace(/\s+/g, " ");
  return text.length <= 40;
}

export function typeOfText(reading: Reading, parts: Part[], opening: Node) {
  if (styleSets(opening, FONT_STYLES)) {
    return null;
  }
  const sizes = possible(reading, parts, opening, "size").map((value) =>
    pixels(value, reading.model.rem),
  );
  if (!sizes.every((size) => size !== null)) {
    return null;
  }
  const smallest = Math.min(...sizes);
  const lightest = Math.min(
    ...possible(reading, parts, opening, "weight").map(
      (value) => WEIGHT_WORDS[value ?? ""] ?? (Number(value) || 0),
    ),
  );
  return {
    control: reading.level === "APCA" && isControlLabel(opening, parts),
    large: smallest >= 24 || (smallest >= 18.66 && lightest >= 700),
    size: smallest,
    weight: lightest,
  };
}
