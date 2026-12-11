import { type Node, stringOf, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, tokensOf, utilityOf } from "../lib/classes.ts";
import { elementStyles } from "../lib/css.ts";
import { holders, styleSets, tagOf, writtenClasses } from "../lib/elements.ts";
import { rendersImage } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const HEADING = /^h[1-6]$/;

const INHERITED =
  /^(?:text-(?:balance|pretty|wrap|nowrap)|whitespace-(?:nowrap|pre)|truncate|\[(?:text-wrap(?:-mode|-style)?|white-space):.+\])$/;

const SETTLED =
  /^(?:text-(?:balance|pretty|wrap|nowrap)|whitespace-.+|truncate|line-clamp-.+|sr-only|\[(?:text-wrap(?:-mode|-style)?|white-space):.+\])$/;

const WRAP_PROPERTIES = new Set([
  "text-wrap",
  "text-wrap-mode",
  "text-wrap-style",
  "white-space",
]);

const EVERY_ELEMENT = new Set(["*", ":root", "body", "html"]);

const WRAP_STYLES = new Set([
  "textWrap",
  "textWrapMode",
  "textWrapStyle",
  "whiteSpace",
]);

const SHORT = 3;

function added(words: number, text: string) {
  const total = words + text.split(/\s+/).filter(Boolean).length;
  return total > SHORT ? null : total;
}

function wordsAfter(
  node: Node | null | undefined,
  words: number,
): number | null {
  switch (node?.type) {
    case "JSXText": {
      return added(words, stringOf(node) ?? "");
    }
    case "Literal": {
      return added(words, typeof node.value === "string" ? node.value : "");
    }
    case "JSXEmptyExpression": {
      return words;
    }
    case "JSXExpressionContainer": {
      return wordsAfter(node.expression, words);
    }
    case "ConditionalExpression": {
      const consequent = wordsAfter(node.consequent, words);
      const alternate = wordsAfter(node.alternate, words);
      return consequent === null || alternate === null
        ? null
        : Math.max(consequent, alternate);
    }
    case "LogicalExpression": {
      const left =
        node.operator === "&&" ? words : wordsAfter(node.left, words);
      const right = wordsAfter(node.right, words);
      return left === null || right === null ? null : Math.max(left, right);
    }
    case "JSXElement":
    case "JSXFragment": {
      if (node.openingElement && tagOf(node.openingElement) === "br") {
        return 0;
      }
      let line: number | null = words;
      for (const child of node.children ?? []) {
        line = wordsAfter(child, line);
        if (line === null) {
          return null;
        }
      }
      return line;
    }
    default: {
      return null;
    }
  }
}

export const textWrap = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ isTest, options: { functions }, project, report }): Visitor => {
    if (isTest) {
      return {};
    }
    let image = false;
    let wrapped: Set<string> | undefined;
    const read = (opening: Node) =>
      writtenClasses(opening, functions)?.map(utilityOf);
    const wrappedInStylesheet = (tag: string) => {
      wrapped ??= new Set(
        elementStyles(project.root).flatMap(({ elements, property, value }) =>
          WRAP_PROPERTIES.has(property) ||
          (property === "@apply" &&
            tokensOf(value).some((token) => SETTLED.test(utilityOf(token))))
            ? elements.map((element) =>
                EVERY_ELEMENT.has(element) ? "*" : element,
              )
            : [],
        ),
      );
      return wrapped.has("*") || wrapped.has(tag);
    };
    return {
      JSXElement(node: Node) {
        const opening = node.openingElement;
        const tag = (opening && tagOf(opening)) ?? "";
        const heading = HEADING.test(tag);
        const own = opening && read(opening);
        if (
          image ||
          !opening ||
          !own ||
          !(heading || tag === "p") ||
          wordsAfter(node, 0) !== null ||
          styleSets(opening, WRAP_STYLES) ||
          own.some((utility) => SETTLED.test(utility)) ||
          holders(opening).some((holder) => {
            const outer = read(holder);
            return (
              !outer ||
              styleSets(holder, WRAP_STYLES) ||
              outer.some((utility) => INHERITED.test(utility))
            );
          }) ||
          wrappedInStylesheet(tag)
        ) {
          return;
        }
        report({
          message: heading
            ? `<${tag}> wraps wherever the line runs out, which can leave one word on its last line. Add text-balance, which evens out the lines of a heading.`
            : "<p> can end with one word on its last line. Add text-pretty.",
          node: opening,
        });
      },
      Program(node: Node) {
        image = rendersImage(node);
      },
    };
  },
);
