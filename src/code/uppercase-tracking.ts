import {
  nameOf,
  type Node,
  stringOf,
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
  variantsOf,
} from "../lib/classes.ts";
import {
  holders,
  styleSets,
  tagOf,
  writtenClasses,
  writtenText,
} from "../lib/elements.ts";
import { fontSizeOf, fontSizes } from "../lib/font-size.ts";
import { list, number } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { themed } from "../lib/theme.ts";

const SPACED =
  /^(?:tracking-.+|\[letter-spacing:.+\]|(?:font-|\[font-family:).*mono.*)$/;

const RESET =
  /^(?:tracking-.+|\[letter-spacing:.+\]|(?:font-|\[font-family:).*mono.*|normal-case|lowercase|capitalize)$/;

const WRAPPERS = new Set([
  "ChainExpression",
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
]);

const CASED = /[\p{Lu}\p{Ll}\p{Lt}]/u;

const LETTER_STYLES = new Set(["font", "fontFamily", "letterSpacing"]);

const SPACED_SIZE = /--text-([\w-]+?)--letter-spacing\s*:/g;

const spacedSizes = themed(
  (sheets) =>
    new Set(
      sheets.flatMap((css) =>
        [...css.matchAll(SPACED_SIZE)].map(([, name]) => `text-${name}`),
      ),
    ),
);

const FIRST_CHARACTER = new Set(["at", "charAt"]);

function unwrapped(node: Node | undefined): Node | undefined {
  return node && WRAPPERS.has(node.type) ? unwrapped(node.expression) : node;
}

function oneCharacter(element: Node) {
  return (element.children ?? []).some((child) => {
    const expression = unwrapped(child.expression);
    const callee =
      expression?.type === "CallExpression" ? expression.callee : undefined;
    return (
      (expression?.type === "MemberExpression" &&
        expression.computed === true &&
        expression.property?.value === 0) ||
      (callee?.type === "MemberExpression" &&
        FIRST_CHARACTER.has(nameOf(callee.property) ?? ""))
    );
  });
}

function fewCasedLetters(element: Node) {
  const text = writtenText(element);
  return (
    text !== null && (text.match(new RegExp(CASED, "gu")) ?? []).length < 2
  );
}

function showsText(element: Node): boolean {
  return (element.children ?? []).some((child) => {
    const held =
      child.type === "JSXExpressionContainer" ? child.expression : child;
    switch (held?.type) {
      case "JSXText":
      case "Literal": {
        return CASED.test(stringOf(held) ?? "");
      }
      case "JSXElement":
      case "JSXFragment": {
        return showsText(held);
      }
      case "JSXEmptyExpression": {
        return false;
      }
      default: {
        return true;
      }
    }
  });
}

export const uppercaseTracking = ratcheted(
  { functions: list(CLASS_FUNCTIONS), maximum: number(14), theme: list() },
  ({
    file,
    options: { functions, maximum, theme },
    project,
    report,
  }): Visitor => {
    const scale = fontSizes(project, theme, file);
    const spacedScale = spacedSizes(project, theme, false, file);
    const sizeOf = (token: string) => fontSizeOf(utilityOf(token), scale);
    const found: { node: Node; px: number; size: string }[] = [];
    const settled = new Set<Node>();
    const spaced = (opening: Node) => {
      const classes = writtenClasses(opening, functions);
      return (
        !classes ||
        styleSets(opening, LETTER_STYLES) ||
        classes.some((token) => SPACED.test(utilityOf(token)))
      );
    };
    return {
      JSXElement(node: Node) {
        const opening = node.openingElement;
        if (!opening) {
          return;
        }
        if (
          classStrings(valueNode(classAttribute(opening)), constantsOf(opening))
            .flatMap(({ text }) => tokensOf(text))
            .some((token) => RESET.test(utilityOf(token)))
        ) {
          for (let holder = node.parent; holder; holder = holder.parent) {
            settled.add(holder);
          }
        }
        const classes = tagOf(opening) && writtenClasses(opening, functions);
        if (!classes || !showsText(node)) {
          return;
        }
        const base = new Set(
          classes
            .filter((token) => variantsOf(token).length === 0)
            .map(utilityOf),
        );
        const [size, ...others] = classes.filter(
          (token) =>
            variantsOf(token).length === 0 && Number.isFinite(sizeOf(token)),
        );
        const px = size ? sizeOf(size) : Number.NaN;
        if (
          size &&
          others.length === 0 &&
          px <= maximum &&
          !spacedScale.has(utilityOf(size).split("/")[0] ?? "") &&
          base.has("uppercase") &&
          !base.has("sr-only") &&
          !fewCasedLetters(node) &&
          !oneCharacter(node) &&
          ![opening, ...holders(opening)].some(spaced)
        ) {
          found.push({ node, px, size });
        }
      },
      "Program:exit"() {
        for (const { node, px, size } of found) {
          if (!settled.has(node)) {
            report({
              message: `uppercase on ${px}px text (${size}) keeps the letter spacing drawn for lowercase, so the capitals crowd. Add tracking-wider (0.05em).`,
              node: node.openingElement ?? node,
            });
          }
        }
      },
    };
  },
);
