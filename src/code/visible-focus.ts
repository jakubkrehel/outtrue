import { join } from "node:path";

import { isDisabledLiterally } from "../lib/accessibility.ts";
import {
  attributeName,
  cookedOf,
  elementName,
  elementOf,
  FUNCTIONS,
  nameOf,
  type Node,
  type Report,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { isShadowed } from "../lib/bindings.ts";
import {
  CLASS_FUNCTIONS,
  classAttribute,
  constantsOf,
  tokensOf,
  utilityOf,
  variantOf,
  variantsOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  certainClasses,
  describe,
  expressionOf,
  holders,
  hostTag,
  isMerged,
  isOn,
  keyOf,
  styleSets,
  textOf,
  TYPED_INPUTS,
  writtenClasses,
} from "../lib/elements.ts";
import {
  focusAround,
  focusSheets,
  isAnchor,
  SETTING_VARIANT,
  tabIndexOf,
} from "../lib/focus.ts";
import { isDefault, localsOf, sourceOf } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindMajor } from "../lib/tailwind.ts";
const BUTTON_INPUTS = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

const ROLES = new Set([
  "button",
  "checkbox",
  "combobox",
  "link",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
  "radio",
  "slider",
  "spinbutton",
  "switch",
  "tab",
  "treeitem",
]);

const SHOWS_FOCUS = /focus|highlight|selected|active-item|ui-active/;

const DRAWS_NOTHING =
  /^(?:outline-(?:none|hidden|0|transparent|offset-.+)|ring-(?:0|transparent)|shadow-none|border-(?:0|none|transparent)|z-.+|transition(?:-.+)?|duration-.+|ease-.+|delay-.+|cursor-.+|\[outline:none\])$/;

const UNSEEN = new Set(["hidden", "invisible", "opacity-0", "sr-only"]);

const FOCUS_STATE = /focus|highlight/i;

const REPLACEMENT = "focus-visible:outline-2 focus-visible:outline-offset-2";

const SETS_OUTLINE_STYLE =
  /^(?:outline-(?:solid|dashed|dotted|double)|\[outline(?:-style)?:.+\])$/;

const OUTLINE_WIDTH =
  /^outline(?:-[1-9]\d*|-\[(?:length:)?(?:[1-9]|0?\.\d)[^\]]*\])?$/;

interface Written {
  node: Node;
  text: string;
}

function isReachable(opening: Node, tag: string | null, link: boolean) {
  const index = tabIndexOf(opening);
  if (typeof index === "number" && index < 0) {
    return false;
  }
  if (link) {
    return attributeOf(opening, "legacyBehavior") === undefined;
  }
  if (
    (tag === "button" ||
      tag === "input" ||
      tag === "select" ||
      tag === "textarea") &&
    isDisabledLiterally(opening)
  ) {
    return false;
  }
  switch (tag) {
    case "a": {
      const href = attributeOf(opening, "href");
      const held = expressionOf(href);
      return (
        typeof index === "number" ||
        (href !== undefined &&
          !(held?.type === "Literal" && held.value === null))
      );
    }
    case "button":
    case "select":
    case "summary": {
      return true;
    }
    case "input":
    case "textarea": {
      const attribute = tag === "input" && attributeOf(opening, "type");
      const type = attribute ? textOf(attribute)?.toLowerCase() : "text";
      if (!type) {
        return false;
      }
      return (
        BUTTON_INPUTS.has(type) ||
        (TYPED_INPUTS.has(type) &&
          textOf(attributeOf(opening, "role")) !== "combobox" &&
          !attributeOf(opening, "aria-activedescendant") &&
          !attributeOf(opening, "list"))
      );
    }
    case null: {
      return false;
    }
    default: {
      return (
        typeof index === "number" &&
        ROLES.has(textOf(attributeOf(opening, "role")) ?? "")
      );
    }
  }
}

function removes(token: string, modern: () => boolean) {
  const utility = utilityOf(token);
  return (
    variantsOf(token).every(
      (variant) =>
        variant === "focus" ||
        variant === "focus-visible" ||
        SETTING_VARIANT.test(variant),
    ) &&
    (utility === "outline-none" ||
      utility === "[outline:none]" ||
      ((utility === "outline-hidden" || utility === "outline-0") && modern()))
  );
}

function showsFocus(token: string) {
  return (
    variantsOf(token).some((variant) => SHOWS_FOCUS.test(variant)) &&
    !DRAWS_NOTHING.test(utilityOf(token))
  );
}

function unconditional(
  node: Node | null | undefined,
  constants: Map<string, Node>,
  open = new Set<Node>(),
): Written[] {
  const each = (child: Node | null | undefined) =>
    unconditional(child, constants, open);
  switch (node?.type) {
    case "Literal": {
      return typeof node.value === "string" ? [{ node, text: node.value }] : [];
    }
    case "TemplateLiteral": {
      return [
        ...(node.quasis ?? []).map((quasi) => ({
          node: quasi,
          text: cookedOf(quasi) ?? "",
        })),
        ...(node.expressions ?? []).flatMap(each),
      ];
    }
    case "JSXExpressionContainer":
    case "TSAsExpression":
    case "TSSatisfiesExpression": {
      return each(node.expression);
    }
    case "CallExpression": {
      return (node.arguments ?? []).flatMap(each);
    }
    case "ArrayExpression": {
      return (node.elements ?? []).flatMap(each);
    }
    case "Identifier": {
      const constant = constants.get(nameOf(node) ?? "");
      if (!constant || open.has(constant) || isShadowed(node)) {
        return [];
      }
      open.add(constant);
      const found = each(constant).map(({ text }) => ({ node, text }));
      open.delete(constant);
      return found;
    }
    default: {
      return [];
    }
  }
}

function namesIn(node: Node | null | undefined): string[] {
  switch (node?.type) {
    case "Identifier": {
      return [nameOf(node) ?? ""];
    }
    case "MemberExpression": {
      return [
        ...namesIn(node.object),
        ...(node.computed ? [] : [nameOf(node.property) ?? ""]),
      ];
    }
    case "ChainExpression": {
      return namesIn(node.expression);
    }
    case "UnaryExpression": {
      return namesIn(node.argument);
    }
    case "CallExpression": {
      return namesIn(node.callee);
    }
    case "BinaryExpression":
    case "LogicalExpression": {
      return [...namesIn(node.left), ...namesIn(node.right)];
    }
    default: {
      return [];
    }
  }
}

function conditionsOf(node: Node | null | undefined): string[] {
  switch (node?.type) {
    case "ConditionalExpression": {
      return [
        ...namesIn(node.test),
        ...conditionsOf(node.consequent),
        ...conditionsOf(node.alternate),
      ];
    }
    case "LogicalExpression": {
      return [...namesIn(node.left), ...conditionsOf(node.right)];
    }
    case "ObjectExpression": {
      return (node.properties ?? []).flatMap((property) =>
        namesIn(valueNode(property)).concat(conditionsOf(valueNode(property))),
      );
    }
    case "JSXExpressionContainer":
    case "TSAsExpression":
    case "TSSatisfiesExpression": {
      return conditionsOf(node.expression);
    }
    case "CallExpression": {
      return (node.arguments ?? []).flatMap(conditionsOf);
    }
    case "ArrayExpression": {
      return (node.elements ?? []).flatMap(conditionsOf);
    }
    case "TemplateLiteral": {
      return (node.expressions ?? []).flatMap(conditionsOf);
    }
    default: {
      return [];
    }
  }
}

function tracksFocus(opening: Node) {
  return (opening.attributes ?? []).some((attribute) =>
    /^(?:on(?:Focus|Blur)|whileFocus$)/.test(attributeName(attribute) ?? ""),
  );
}

function styleRemoval(opening: Node, seen: Set<string>) {
  const written = expressionOf(attributeOf(opening, "style"));
  const style = /^TS(?:As|Satisfies)Expression$/.test(written?.type ?? "")
    ? written?.expression
    : written;
  return outlineIn(style, seen);
}

function outlineIn(
  style: Node | undefined,
  seen: Set<string>,
): Written | undefined {
  if (style?.type !== "ObjectExpression") return undefined;
  for (const property of (style.properties ?? []).toReversed()) {
    if (
      property.type === "SpreadElement" &&
      property.argument?.type === "ObjectExpression"
    ) {
      const hidden = outlineIn(property.argument, seen);
      if (hidden) return hidden;
      continue;
    }
    const key = keyOf(property);
    if (key === null) {
      seen.add("outlineStyle");
      seen.add("outlineWidth");
      return undefined;
    }
    if (key !== "outline" && key !== "outlineStyle" && key !== "outlineWidth")
      continue;
    const value = valueNode(property);
    const literal = value?.type === "Literal" ? value.value : undefined;
    const width = key !== "outlineStyle" && !seen.has("outlineWidth");
    const line = key !== "outlineWidth" && !seen.has("outlineStyle");
    const zero = literal === 0 || literal === "0" || literal === "0px";
    if (
      (width && zero) ||
      (line && (literal === "none" || (key === "outline" && zero)))
    ) {
      return { node: property, text: `${key}: ${JSON.stringify(literal)}` };
    }
    if (width) seen.add("outlineWidth");
    if (line) seen.add("outlineStyle");
  }
  return undefined;
}

function isRendered(opening: Node) {
  const holder = opening.parent?.parent;
  const body = holder?.type === "ReturnStatement" ? holder.parent : undefined;
  const rendering =
    body?.type === "BlockStatement" ? body.parent : (holder ?? undefined);
  const container =
    rendering && FUNCTIONS.has(rendering.type) ? rendering.parent : undefined;
  const owner =
    container?.type === "JSXExpressionContainer" ? container.parent : undefined;
  const component =
    owner?.type === "JSXAttribute" ? owner.parent : owner?.openingElement;
  return component !== undefined && hostTag(component) === null;
}

const BACKGROUND = new Set(["background", "backgroundColor"]);

function transparentField(
  opening: Node,
  classes: string[],
  functions: string[],
) {
  if (!classes.includes("bg-transparent")) {
    return false;
  }
  const tag = hostTag(opening);
  const type = textOf(attributeOf(opening, "type"))?.toLowerCase() ?? "text";
  return (
    (tag === "textarea" || (tag === "input" && TYPED_INPUTS.has(type))) &&
    !styleSets(opening, BACKGROUND) &&
    !classes.some((token) => {
      const utility = utilityOf(token);
      return (
        (utility.startsWith("bg-") && utility !== "bg-transparent") ||
        /^\[background(?:-color)?:/i.test(utility)
      );
    }) &&
    certainClasses(opening, functions) !== null
  );
}

function showsOtherwise(opening: Node, classes: string[]) {
  return (
    isMerged(opening) ||
    isRendered(opening) ||
    isOn(attributeOf(opening, "hidden")) ||
    tracksFocus(opening) ||
    holders(opening).some(tracksFocus) ||
    classes.some(
      (token) =>
        isAnchor(token) ||
        (variantsOf(token).length === 0 && UNSEEN.has(utilityOf(token))),
    ) ||
    [
      valueNode(classAttribute(opening)),
      expressionOf(attributeOf(opening, "style")),
    ].some((written) =>
      conditionsOf(written).some((name) => FOCUS_STATE.test(name)),
    )
  );
}

function isFocusState(token: string) {
  const variants = variantsOf(token);
  return (
    variants.some(
      (variant) => variant === "focus" || variant === "focus-visible",
    ) &&
    variants.every(
      (variant) =>
        variant === "focus" ||
        variant === "focus-visible" ||
        SETTING_VARIANT.test(variant),
    )
  );
}

function deadOutlines(
  classes: string[],
  removals: Written[],
  modern: () => boolean,
) {
  if (
    !removals.some(({ text }) =>
      /^outline-(?:none|hidden)$/.test(utilityOf(text)),
    ) ||
    classes.some((token) => SETS_OUTLINE_STYLE.test(utilityOf(token))) ||
    !modern()
  ) {
    return [];
  }
  const dead = classes.filter(
    (token) => isFocusState(token) && /^outline(?:-|$)/.test(utilityOf(token)),
  );
  return dead.some((token) => OUTLINE_WIDTH.test(utilityOf(token))) ? dead : [];
}

function removalsOf(opening: Node, modern: () => boolean) {
  const value = valueNode(classAttribute(opening));
  return value
    ? unconditional(value, constantsOf(value)).flatMap(({ node, text }) =>
        tokensOf(text)
          .filter((token) => removes(token, modern))
          .map((token) => ({ node, text: token })),
      )
    : [];
}

function reportOf(
  opening: Node,
  removals: Written[],
  dead: string[],
): Report | undefined {
  const seen = new Set<string>();
  const style = styleRemoval(opening, seen);
  const found = removals.filter(
    ({ text }) =>
      !seen.has(
        utilityOf(text) === "outline-0" ? "outlineWidth" : "outlineStyle",
      ),
  );
  const element = describe(opening);
  const [first] = found;
  if (first) {
    const named = found.map(({ text }) => text).join(" ");
    const many = found.length > 1;
    const width = dead.find((token) => OUTLINE_WIDTH.test(utilityOf(token)));
    return {
      message: width
        ? `${named} ${many ? "set" : "sets"} the outline style to none on Tailwind 4, so ${width} draws no focus ring on this ${element} and a keyboard user can't see where focus is. Add ${variantOf(width)}outline-solid, or remove ${named}.`
        : `${named} ${many ? "hide" : "hides"} the focus ring on this ${element} and no other focus style is written, so a keyboard user can't see where focus is. Remove ${named} to keep the browser's ring, or replace ${many ? "them" : "it"} with ${REPLACEMENT}.`,
      node: first.node,
    };
  }
  return (
    style && {
      message: `${style.text} in the style hides the focus ring on this ${element} and no other focus style is written, so a keyboard user can't see where focus is. Remove ${style.text} to keep the browser's ring.`,
      node: style.node,
    }
  );
}

export const visibleFocus = ratcheted(
  { functions: list(CLASS_FUNCTIONS), links: list([]), theme: list() },
  ({
    file,
    options: { functions, links, theme },
    project,
    report,
  }): Visitor => {
    const { root } = project;
    const linkNames = new Set(links);
    const around = focusAround();
    const sheets = focusSheets(project, file, theme);
    const candidates: { opening: Node; report: Report; tokens: string[] }[] =
      [];
    let major: [number | undefined] | undefined;
    const modern = () => {
      major ??= [tailwindMajor(join(root, file))];
      return (major[0] ?? 0) >= 4;
    };
    return {
      ...around.visitor,
      ImportDeclaration(node: Node) {
        sheets.read(node);
        if (sourceOf(node) === "next/link") {
          for (const local of localsOf(node, isDefault)) {
            linkNames.add(local);
          }
        }
      },
      JSXOpeningElement(node: Node) {
        const link = linkNames.has(elementName(elementOf(node)));
        const classes = writtenClasses(node, functions);
        if (
          !isReachable(node, hostTag(node), link) ||
          !classes ||
          showsOtherwise(node, classes)
        ) {
          return;
        }
        const removals = removalsOf(node, modern);
        const dead = deadOutlines(classes, removals, modern);
        if (
          (dead.length === 0 && transparentField(node, classes, functions)) ||
          classes.some((token) => showsFocus(token) && !dead.includes(token))
        ) {
          return;
        }
        const found = reportOf(node, removals, dead);
        if (found) {
          candidates.push({ opening: node, report: found, tokens: classes });
        }
      },
      "Program:exit"() {
        for (const { opening, report: found, tokens } of candidates) {
          const tag = hostTag(opening);
          if (!around.drawn(opening) && !sheets.styles(tokens, tag)) {
            report(found);
          }
        }
      },
    };
  },
);
