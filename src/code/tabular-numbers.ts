import {
  lastName,
  type Node,
  stringOf,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { CLASS_FUNCTIONS, tokensOf, utilityOf } from "../lib/classes.ts";
import { type ElementStyle, elementStyles } from "../lib/css.ts";
import {
  holders,
  keyOf,
  styleSets,
  tagOf,
  writtenClasses,
} from "../lib/elements.ts";
import { rendersImage } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const FORMATTERS = new Set(["padStart", "toFixed", "toLocaleString"]);

const SETTLED =
  /^(?:(?:tabular|proportional)-nums|font-.*mono.*|\[font-(?:feature-settings|variant-numeric):.*(?:[pt]num|(?:tabular|proportional)-nums).*\]|font-features-\[.*[pt]num.*\])$/;

const NO_EFFECT = new Set(["code", "kbd", "pre", "samp", "title"]);

const EVERY_ELEMENT = new Set(["*", ":root", "body", "html"]);

function settlesNumbers({ property, value }: ElementStyle) {
  switch (property) {
    case "@apply": {
      return tokensOf(value).some((token) => SETTLED.test(utilityOf(token)));
    }
    case "font":
    case "font-family": {
      return /mono/i.test(value);
    }
    case "font-feature-settings": {
      return /[pt]num/.test(value);
    }
    case "font-variant-numeric": {
      return /(?:tabular|proportional)-nums/.test(value);
    }
    default: {
      return false;
    }
  }
}

const FONT_STYLES = new Set([
  "font",
  "fontFamily",
  "fontFeatureSettings",
  "fontVariantNumeric",
]);

// Not era: on its own it leaves the default fields on, and they print the date in digits.
const WORD_PARTS = new Set(["dayPeriod", "weekday"]);

const DIGIT_PARTS = new Set([
  "dateStyle",
  "day",
  "fractionalSecondDigits",
  "hour",
  "minute",
  "second",
  "timeStyle",
  "year",
]);

const MONTH_NAMES = new Set(["long", "narrow", "short"]);

function prose(element: Node | undefined) {
  const words = (element?.children ?? []).flatMap((child) =>
    child.type === "JSXText"
      ? ((stringOf(child) ?? "").match(/\p{L}+/gu) ?? [])
      : [],
  );
  return words.length > 3;
}

function wordsOnly(call: Node) {
  const options = call.arguments?.[1];
  let words = false;
  for (const property of options?.type === "ObjectExpression"
    ? (options.properties ?? [])
    : []) {
    const key = keyOf(property) ?? "";
    const month = key === "month" ? valueNode(property) : undefined;
    if (
      DIGIT_PARTS.has(key) ||
      (month?.type === "Literal" && !MONTH_NAMES.has(String(month.value)))
    ) {
      return false;
    }
    words ||= key === "month" || WORD_PARTS.has(key);
  }
  return words;
}

export const tabularNumbers = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ isTest, options: { functions }, project, report }): Visitor => {
    if (isTest) {
      return {};
    }
    const reported = new Set<Node>();
    let image = false;
    let settled: Set<string> | undefined;
    const settledInStylesheet = (openings: Node[]) => {
      settled ??= new Set(
        elementStyles(project.root).flatMap((style) =>
          settlesNumbers(style)
            ? style.elements.map((element) =>
                EVERY_ELEMENT.has(element) ? "*" : element,
              )
            : [],
        ),
      );
      const tags = settled;
      return (
        tags.has("*") || openings.some((held) => tags.has(tagOf(held) ?? ""))
      );
    };
    const read = (opening: Node) =>
      writtenClasses(opening, functions)?.map(utilityOf);
    return {
      JSXExpressionContainer(node: Node) {
        const call = node.expression;
        const element = node.parent;
        const opening = element?.openingElement;
        const formatter =
          call?.type === "CallExpression" &&
          call.callee?.type === "MemberExpression"
            ? (lastName(call.callee) ?? "")
            : "";
        if (
          image ||
          !call ||
          element?.type !== "JSXElement" ||
          !opening ||
          !tagOf(opening) ||
          !FORMATTERS.has(formatter) ||
          reported.has(opening) ||
          (formatter === "toLocaleString" && wordsOnly(call)) ||
          prose(element) ||
          (element.parent?.type === "JSXElement" && prose(element.parent))
        ) {
          return;
        }
        const openings = [opening, ...holders(opening)];
        const set =
          settledInStylesheet(openings) ||
          openings.some((holder) => {
            const utilities = read(holder);
            return (
              !utilities ||
              NO_EFFECT.has(tagOf(holder) ?? "") ||
              styleSets(holder, FONT_STYLES) ||
              utilities.some((utility) => SETTLED.test(utility))
            );
          });
        if (!set) {
          reported.add(opening);
          report({
            message: `<${tagOf(opening)}> shows a number from ${formatter}() in digits of different widths, so the text shifts when the number changes and columns of numbers don't line up. Add tabular-nums.`,
            node: opening,
          });
        }
      },
      Program(node: Node) {
        image = rendersImage(node);
      },
    };
  },
);
