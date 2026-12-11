import { cookedOf, type Node, valueNode, type Visitor } from "./ast.ts";
import {
  classAttribute,
  classStrings,
  constantsOf,
  tokensOf,
  utilityOf,
  variantsOf,
} from "./classes.ts";
import { attributeOf, expressionOf, holders } from "./elements.ts";
import { resolveImport, sourceOf } from "./imports.ts";
import { type Project } from "./paths.ts";
import { themed } from "./theme.ts";

export const SETTING_VARIANT =
  /^(?:sm|md|lg|\d*xl|(?:max|min)-.+|@.*|\[@.+|dark|ltr|rtl|motion-safe|motion-reduce|contrast-more|contrast-less|portrait|landscape)$/;

const FOCUS_LIKE = /focus|highlight/;

const RELATIONAL =
  /^(?:group|peer|in|has|\*{1,2})(?:-|$)|focus-within|^\[.*(?:has\(|[_>+~*])/;

const COMMENT = /\/\*[\s\S]*?\*\//g;

const CLASS_SELECTOR = /\.(-?[_a-zA-Z][\w-]*)/g;

const UTILITY_RULE = /^@utility\s+([\w-]+)/;

const FOCUS_APPLY = /^@apply\b[\s\S]*\bfocus/;

const RING_PROPERTY = /^(?:outline|outline-style|box-shadow)\s*:([\s\S]*)$/;

const NO_RING = /\b(?:none|hidden|transparent)\b|^\s*0(?:px)?\s*$/;

const APPLIED_NOTHING =
  /^(?:outline-(?:none|hidden|0|offset-.+)|ring-(?:0|transparent|offset-.+)|shadow-none)$/;

function classesIn(preludes: string[]) {
  return preludes.flatMap((prelude) => {
    const [, utility] = UTILITY_RULE.exec(prelude) ?? [];
    return utility
      ? [utility]
      : [...prelude.matchAll(CLASS_SELECTOR)].map(([, name = ""]) => name);
  });
}

function drawsRing(written: string) {
  if (written.startsWith("@apply")) {
    return tokensOf(written.slice("@apply".length)).some((token) => {
      const utility = utilityOf(token);
      return (
        /^(?:ring|shadow|outline)(?:-|$)/.test(utility) &&
        !APPLIED_NOTHING.test(utility)
      );
    });
  }
  const [, value] = RING_PROPERTY.exec(written) ?? [];
  return value !== undefined && !NO_RING.test(value);
}

const focusStyles = themed((sheets: string[]) => {
  const classes = new Set<string>();
  let global = false;
  for (const sheet of sheets) {
    const css = sheet.replace(COMMENT, "");
    const preludes: string[] = [];
    let start = 0;
    let quote = "";
    for (let index = 0; index < css.length; index += 1) {
      const char = css[index] ?? "";
      if (quote || char === '"' || char === "'") {
        quote = quote === "" ? char : quote === char ? "" : quote;
        continue;
      }
      if (char !== "{" && char !== "}" && char !== ";") {
        continue;
      }
      const written = css.slice(start, index).trim();
      start = index + 1;
      if (char === "{") {
        preludes.push(written);
      }
      if (
        (char === "{" && written.includes(":focus")) ||
        FOCUS_APPLY.test(written)
      ) {
        for (const name of classesIn(preludes)) {
          classes.add(name);
        }
      }
      global ||=
        char !== "{" &&
        drawsRing(written) &&
        preludes.some((prelude) => prelude.includes(":focus")) &&
        !preludes.some((prelude) => prelude.startsWith("@layer")) &&
        classesIn(preludes).length === 0;
      if (char === "}") {
        preludes.pop();
      }
    }
  }
  return { classes, global };
});

export function focusSheets(
  project: Project,
  file: string,
  theme: string[] | undefined,
) {
  const imported: string[] = [];
  let styled: { classes: Set<string>; global: boolean }[] | undefined;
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
    styles(tokens: string[]) {
      styled ??= [
        focusStyles(project, theme, true, file),
        focusStyles(project, imported, true),
      ];
      return styled.some(
        ({ classes, global }) =>
          global || tokens.some((token) => classes.has(utilityOf(token))),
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
    drawn(opening: Node | undefined, tokens: string[]) {
      // A bare group lets a component from any file draw focus with group-focus-visible:, so only named groups and peers wait for a relative in this file.
      if (
        outside ||
        tokens.some((token) => utilityOf(token) === "group") ||
        ((!opening || tokens.some(isAnchor)) && drawers.size > 0)
      ) {
        return true;
      }
      const above = opening ? holders(opening) : [];
      return [...drawers].some((drawer) => {
        const around = holders(drawer);
        return (
          drawer === opening ||
          above.includes(drawer) ||
          (opening !== undefined && around.includes(opening)) ||
          around.some((holder) => above.includes(holder) && isGroup(holder))
        );
      });
    },
    visitor,
  };
}
