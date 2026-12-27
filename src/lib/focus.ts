import { cookedOf, type Node, valueNode, type Visitor } from "./ast.ts";
import {
  classAttribute,
  classStrings,
  constantsOf,
  tokensOf,
  utilityOf,
  variantsOf,
} from "./classes.ts";
import { splitTop, walk } from "./css.ts";
import { attributeOf, expressionOf, holders } from "./elements.ts";
import { resolveImport, sourceOf } from "./imports.ts";
import { type Project } from "./paths.ts";
import { themed } from "./theme.ts";

export const SETTING_VARIANT =
  /^(?:sm|md|lg|\d*xl|(?:max|min)-.+|@.*|\[@.+|dark|ltr|rtl|motion-safe|motion-reduce|contrast-more|contrast-less|portrait|landscape)$/;

export const FOCUS_WIDTH =
  /^(?:outline|ring)(?:-[1-9]\d*|-\[(?:length:)?(?:[1-9]|0?\.0*[1-9])[^\]]*\])?$/;

export function isFocusState(token: string) {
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

const FOCUS_LIKE = /focus|highlight/;

const RELATIONAL =
  /^(?:group|peer|in|has|\*{1,2})(?:-|$)|focus-within|^\[.*(?:has\(|[_>+~*])/;

const CLASS_SELECTOR = /\.(-?[_a-zA-Z][\w-]*)/g;

const UTILITY_RULE = /^@utility\s+([\w-]+)/;

const NO_RING = /\b(?:none|hidden|transparent)\b|^\s*0(?:px)?\s*$/;

const APPLIED_NOTHING =
  /^(?:outline-(?:none|hidden|0|offset-.+)|ring-(?:0|transparent|offset-.+)|shadow-none)$/;

function focusTargets(context: readonly string[]) {
  const selectors = context.filter(
    (part) => !part.startsWith("@") || part.startsWith("@utility"),
  );
  const leaf = selectors.at(-1);
  if (!leaf) return [];
  const parent = selectors.at(-2);
  return splitTop(leaf).flatMap((selector) => {
    if (!parent) return [selector];
    if (!selector.startsWith("&")) return [parent + " " + selector];
    return splitTop(parent).map((base) => base + selector.slice(1));
  });
}

function appliedRing(value: string) {
  return tokensOf(value).some((token) => {
    const utility = utilityOf(token);
    return (
      /^(?:ring|shadow|outline)(?:-|$)/.test(utility) &&
      !APPLIED_NOTHING.test(utility)
    );
  });
}

const focusStyles = themed((sheets) => {
  const classes = new Map<string, Set<string>>();
  const tags = new Set<string>();
  for (const sheet of sheets) {
    const { declarations, statements } = walk(sheet);
    for (const { context, name, prelude } of statements) {
      if (name === "apply")
        declarations.push({ context, property: "@apply", value: prelude });
    }
    for (const { context, property, value } of declarations) {
      const applied = property === "@apply";
      const focused = applied && /\bfocus(?:-visible)?:/.test(value);
      if (!focused && !context.some((part) => part.includes(":focus")))
        continue;
      const ring = applied
        ? appliedRing(value)
        : /^(?:outline|outline-style|box-shadow)$/.test(property) &&
          !NO_RING.test(value);
      const feedback =
        /^(?:border(?:-(?:color|width|style))?|background(?:-color)?|color|box-shadow)$/.test(
          property,
        ) && !NO_RING.test(value);
      const layered = context.some((part) => part.startsWith("@layer"));
      for (const selector of focusTargets(context)) {
        if (!focused && !selector.includes(":focus")) continue;
        const utility = UTILITY_RULE.exec(selector)?.[1];
        const names = utility
          ? [utility]
          : [...selector.matchAll(CLASS_SELECTOR)].map(
              (match) => match[1] ?? "",
            );
        if (names.length) {
          if (!ring && /^(?:outline|outline-style|box-shadow)$/.test(property))
            continue;
          const tag =
            /^([\w-]+)\.[\w-]+:focus(?:-visible)?$/.exec(selector)?.[1] ?? "*";
          const styled = classes.get(tag) ?? new Set<string>();
          for (const name of names) styled.add(name);
          classes.set(tag, styled);
          continue;
        }
        const match = /^([\w-]+|\*)?:focus(?:-visible)?$/.exec(selector);
        if (!match) continue;
        const tag = match[1] ?? "*";
        if (
          (ring && !layered) ||
          (feedback && (tag === "input" || tag === "textarea"))
        )
          tags.add(tag);
      }
    }
  }
  return { classes, tags };
});

export function focusSheets(
  project: Project,
  file: string,
  theme: string[] | undefined,
) {
  const imported: string[] = [];
  let styled: ReturnType<typeof focusStyles>[] | undefined;
  return {
    read(declaration: Node) {
      const source = sourceOf(declaration) ?? "";
      const sheet = source.endsWith(".css")
        ? resolveImport(file, source, project.alias)
        : null;
      if (sheet) {
        imported.push(sheet);
      }
    },
    styles(tokens: string[], tag: string | null) {
      styled ??= [
        focusStyles(project, theme, true, file),
        focusStyles(project, imported, true),
      ];
      return styled.some(
        ({ classes, tags }) =>
          tags.has("*") ||
          (tag !== null && tags.has(tag)) ||
          tokens.some(
            (token) =>
              classes.get("*")?.has(utilityOf(token)) ||
              (tag !== null && classes.get(tag)?.has(utilityOf(token))),
          ),
      );
    },
  };
}

function numberOf(node: Node | undefined) {
  const { value } = node ?? {};
  if (node?.type !== "Literal") {
    return Number.NaN;
  }
  if (typeof value === "string") {
    return value.trim() === "" ? Number.NaN : Number(value);
  }
  return typeof value === "number" ? value : Number.NaN;
}

export function tabIndexOf(opening: Node) {
  const attribute =
    attributeOf(opening, "tabIndex") ?? attributeOf(opening, "tabindex");
  if (!attribute) {
    return undefined;
  }
  const held = expressionOf(attribute);
  const index =
    held?.type === "UnaryExpression" && held.operator === "-"
      ? -numberOf(held.argument)
      : numberOf(held);
  return Number.isNaN(index) ? null : index;
}

export function isAnchor(token: string) {
  return /^(?:group|peer)(?:\/.+)?$/.test(utilityOf(token));
}

function drawsAround(token: string) {
  const variants = variantsOf(token);
  return (
    variants.some((variant) => FOCUS_LIKE.test(variant)) &&
    variants.some((variant) => RELATIONAL.test(variant))
  );
}

function ownerOf(node: Node) {
  for (let current = node.parent; current; current = current.parent) {
    if (current.type === "JSXAttribute") {
      return current.parent;
    }
    if (current.type === "JSXElement" || current.type === "JSXFragment") {
      return undefined;
    }
  }
  return null;
}

function isGroup(opening: Node) {
  const value = valueNode(classAttribute(opening));
  return (
    value !== undefined &&
    classStrings(value, constantsOf(value)).some(({ text }) =>
      tokensOf(text).some((token) => /^group(?:\/.+)?$/.test(utilityOf(token))),
    )
  );
}

export function focusAround() {
  const drawers = new Set<Node>();
  let outside = false;
  const mark = (node: Node, text: string | null | undefined) => {
    if (!text || !FOCUS_LIKE.test(text) || !tokensOf(text).some(drawsAround)) {
      return;
    }
    const owner = ownerOf(node);
    if (owner === null) {
      outside = true;
    } else if (owner) {
      drawers.add(owner);
    }
  };
  const visitor: Visitor = {
    Literal(node: Node) {
      if (typeof node.value === "string") {
        mark(node, node.value);
      }
    },
    TemplateElement(node: Node) {
      mark(node, cookedOf(node));
    },
  };
  return {
    drawn(opening: Node) {
      if (outside) return true;
      const above = holders(opening);
      return [...drawers].some((drawer) => {
        const around = holders(drawer);
        return (
          drawer === opening ||
          above.includes(drawer) ||
          around.includes(opening) ||
          around.some((holder) => above.includes(holder) && isGroup(holder))
        );
      });
    },
    visitor,
  };
}

export const ALWAYS_FOCUSABLE = new Set([
  "button",
  "iframe",
  "select",
  "summary",
  "textarea",
]);

export const DISABLEABLE = new Set(["button", "input", "select", "textarea"]);
