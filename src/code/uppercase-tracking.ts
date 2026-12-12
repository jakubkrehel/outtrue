import {
  nameOf,
  type Node,
  stringOf,
  unwrapped,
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
  certainClasses,
  holders,
  styleSets,
  tagOf,
  writtenClasses,
  writtenText,
} from "../lib/elements.ts";
import { fontSizeOf, fontSizes } from "../lib/font-size.ts";
import { list, number } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { themed, uncommented } from "../lib/theme.ts";

const SPACED =
  /^(?:tracking-.+|\[letter-spacing:.+\]|(?:font-|\[font-family:).*mono.*)$/;

const RESET = new Set(["normal-case", "lowercase", "capitalize"]);

const CASED = /[\p{Lu}\p{Ll}\p{Lt}]/u;

const SIZE_OR_CASE = new Set(["fontSize", "textTransform"]);

const LETTER_STYLES = new Set(["font", "fontFamily", "letterSpacing"]);

const SPACED_SIZE = /--text-([\w-]+?)--letter-spacing\s*:/g;

const spacedSizes = themed(
  (sheets) =>
    new Set(
      sheets.flatMap((css) =>
        [...uncommented(css).matchAll(SPACED_SIZE)].map(
          ([, name]) => `text-${name}`,
        ),
      ),
    ),
);

const FIRST_CHARACTER = new Set(["at", "charAt"]);

function oneCharacter(element: Node) {
  return (element.children ?? []).some((child) => {
    const value = unwrapped(child.expression);
    const expression =
      value?.type === "ChainExpression" ? value.expression : value;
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
      "JSXElement:exit"(node: Node) {
        const opening = node.openingElement;
        if (!opening) {
          return;
        }
        const groups = classStrings(
          valueNode(classAttribute(opening)),
          constantsOf(opening),
          functions,
        ).map(({ text }) => tokensOf(text));
        if (
          groups
            .flat()
            .map(utilityOf)
            .some((utility) => SPACED.test(utility) || RESET.has(utility))
        ) {
          for (let holder = node.parent; holder; holder = holder.parent) {
            settled.add(holder);
          }
        }
        if (settled.has(node) || !tagOf(opening)) {
          return;
        }
        const base = writtenClasses(opening, functions)?.filter(
          (token) => !variantsOf(token).length,
        );
        const uppercase = base?.find(
          (token) => utilityOf(token) === "uppercase",
        );
        if (
          !base ||
          !uppercase ||
          base.some((token) => utilityOf(token) === "sr-only")
        ) {
          return;
        }
        const [size, ...others] = base.filter((token) =>
          Number.isFinite(sizeOf(token)),
        );
        if (
          !size ||
          others.length ||
          spacedScale.has(utilityOf(size).split("/")[0] ?? "")
        ) {
          return;
        }
        const px = sizeOf(size);
        if (
          px > maximum ||
          styleSets(opening, SIZE_OR_CASE) ||
          !showsText(node) ||
          fewCasedLetters(node) ||
          oneCharacter(node) ||
          [opening, ...holders(opening)].some(spaced)
        ) {
          return;
        }
        if (
          groups.some(
            (tokens) => tokens.includes(size) && tokens.includes(uppercase),
          ) ||
          certainClasses(opening, functions)
        ) {
          report({
            message: `uppercase on ${px}px text (${size}) keeps the letter spacing drawn for lowercase, so the capitals crowd. Add tracking-wider (0.05em).`,
            node: opening,
          });
        }
      },
    };
  },
);
