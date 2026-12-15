import { join } from "node:path";
import {
  attributeName,
  type Node,
  openingOf,
  type Visitor,
} from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  classAttribute,
  utilityOf,
  variantOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  certainClasses,
  hasSpread,
  hasText,
  isOn,
  tagOf,
  textOf,
  TYPED_INPUTS,
  writtenClasses,
} from "../lib/elements.ts";
import { readFresh } from "../lib/files.ts";
import { folders, map, string } from "../lib/options.ts";
import {
  componentKey,
  isUnder,
  primitivesByName,
  sameFramework,
} from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

const ELEMENTS: Record<string, string> = {
  button: "Button",
  hr: "Separator",
  input: "Input",
  "input[type=checkbox]": "Checkbox",
  "input[type=radio]": "Radio",
  "input[type=range]": "Slider",
  kbd: "Kbd",
  label: "Label",
  textarea: "Textarea",
};

const LIBRARIES =
  /^(?:radix-ui|@base-ui-components\/react|@base-ui\/react|react-aria-components)(?:\/|$)/;

const IMPORT = /\bimport\s+([\w$\s{},*]+?)\s+from\s*["']([^"']+)["']/g;

function importsPart(text: string, part: string) {
  const own = `@radix-ui/react-${part.toLowerCase()}`;
  const named = new RegExp(`\\b${part}\\b`);
  return [...text.matchAll(IMPORT)].some(
    ([, clause = "", source = ""]) =>
      source === own || (LIBRARIES.test(source) && named.test(clause)),
  );
}

const RENDERS: Record<string, (text: string) => boolean> = {
  hr: (text) =>
    /<hr\b|\brole=\{?\s*["'`]separator["'`]/.test(text) ||
    importsPart(text, "Separator"),
  kbd: (text) => /<kbd\b/.test(text),
  label: (text) => /<label\b/.test(text) || importsPart(text, "Label"),
};

const TAKES_HOLDER_LOOK = new Set(["hr", "kbd", "label"]);

const PHRASING = new Set([
  "abbr",
  "b",
  "br",
  "code",
  "em",
  "i",
  "small",
  "span",
  "strong",
  "sub",
  "sup",
]);

const STRINGS = new Set([
  "BinaryExpression",
  "JSXEmptyExpression",
  "Literal",
  "TemplateLiteral",
  "UnaryExpression",
]);

function isString(node: Node | undefined): boolean {
  if (node?.type === "ConditionalExpression") {
    return isString(node.consequent) && isString(node.alternate);
  }
  if (/^TS(?:As|NonNull|Satisfies)Expression$/.test(node?.type ?? "")) {
    return isString(node?.expression);
  }
  return STRINGS.has(node?.type ?? "");
}

function isPhrase(node: Node): boolean {
  if (
    node.type === "JSXText" ||
    node.type === "SvelteText" ||
    node.type === "VText"
  ) {
    return true;
  }
  if (
    node.type === "JSXExpressionContainer" ||
    node.type === "SvelteMustacheTag" ||
    node.type === "VExpressionContainer"
  ) {
    return isString(node.expression);
  }
  const opening = openingOf(node);
  return (
    opening !== undefined &&
    PHRASING.has(tagOf(opening) ?? "") &&
    !hasSpread(opening) &&
    (node.children ?? []).every(isPhrase)
  );
}

const SURFACE = /^(?:bg|border|ring|shadow)(?:-|$)/;

function isTextLabel(opening: Node) {
  const children = opening.parent?.children ?? [];
  const classes = writtenClasses(opening, CLASS_FUNCTIONS);
  return (
    children.every(isPhrase) &&
    children.some(hasText) &&
    classes !== null &&
    !classes.some((token) => {
      const utility = utilityOf(token);
      return utility === "sr-only" || SURFACE.test(utility);
    })
  );
}

const OVERLAY = "Dialog";

const PASSED = new Set([
  "ArrowFunctionExpression",
  "BlockStatement",
  "ConditionalExpression",
  "FunctionExpression",
  "JSXExpressionContainer",
  "LogicalExpression",
  "ParenthesizedExpression",
  "ReturnStatement",
]);

const BEHIND = /^!?(?:-z-|z-\[-)/;

function isRendered(opening: Node) {
  const holder = opening.parent?.parent;
  if (
    holder?.type === "JSXElement" &&
    holder.openingElement &&
    isOn(attributeOf(holder.openingElement, "asChild"))
  ) {
    return true;
  }
  let current = holder;
  while (current && PASSED.has(current.type)) {
    current = current.parent;
  }
  return (
    current?.type === "JSXAttribute" && attributeName(current) === "render"
  );
}

export const noRebuiltPrimitives = ratcheted(
  { elements: map(), overlay: string(), primitives: folders("design-system") },
  ({
    file,
    options: { elements, overlay, primitives },
    project: { root: cwd },
    report,
  }): Visitor => {
    if (isUnder(file, primitives)) {
      return {};
    }
    const existing = primitivesByName(cwd, primitives);
    const filesOf = (component: string) =>
      (existing.get(component.toLowerCase()) ?? []).filter((candidate) =>
        sameFramework(file, candidate),
      );
    const renders = (tag: string, component: string) => {
      const rendered = RENDERS[tag];
      return (
        rendered === undefined ||
        filesOf(component).some((path) =>
          rendered(readFresh(join(cwd, path)) ?? ""),
        )
      );
    };
    const replacements =
      elements ??
      Object.fromEntries(
        Object.entries(ELEMENTS).filter(
          ([tag, component]) =>
            filesOf(component).length > 0 && renders(tag, component),
        ),
      );
    const layer = overlay ?? (filesOf(OVERLAY).length > 0 ? OVERLAY : "");
    const own = componentKey(file);
    return {
      JSXOpeningElement(node: Node) {
        const tag = tagOf(node);
        if (!tag) {
          return;
        }
        const hidden = tag === "input" && attributeOf(node, "hidden");
        const type = hidden ? "hidden" : textOf(attributeOf(node, "type"));
        if (
          tag === "input" &&
          (hasSpread(node) || (type === null && attributeOf(node, "type")))
        )
          return;
        const typed =
          type === null ? undefined : replacements[`${tag}[type=${type}]`];
        const untyped =
          !elements &&
          tag === "input" &&
          type !== null &&
          !TYPED_INPUTS.has(type)
            ? undefined
            : replacements[tag];
        const replacement = typed ?? untyped;
        const attribute = classAttribute(node);
        if (
          replacement &&
          componentKey(replacement) !== own &&
          (!isRendered(node) || (attribute && !TAKES_HOLDER_LOOK.has(tag))) &&
          (elements || tag !== "label" || isTextLabel(node))
        ) {
          report({
            message: `<${tag}> rebuilds a primitive the design system already has. Use ${replacement}.`,
            node,
          });
        }
        if (!(layer && attribute) || tag === "output") {
          return;
        }
        const tokens = certainClasses(node, CLASS_FUNCTIONS);
        if (!tokens) return;
        const utilities = new Set(tokens.map(utilityOf));
        const decorative =
          tokens.some((token) =>
            BEHIND.test(token.slice(variantOf(token).length)),
          ) ||
          utilities.has("pointer-events-none") ||
          attributeOf(node, "aria-hidden") !== undefined;
        if (utilities.has("fixed") && utilities.has("inset-0") && !decorative) {
          report({
            message: `fixed inset-0 on <${tag}> builds an overlay by hand. Use ${layer}.`,
            node: attribute,
          });
        }
      },
    };
  },
  "elements",
);
