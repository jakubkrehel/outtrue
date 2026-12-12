import { cookedOf, type Node, stringOf, type Visitor } from "../lib/ast.ts";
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

const PROSE_WORDS = 50;
const PROSE_CHARACTERS = 300;

interface Length {
  words: number;
  characters: number;
  line: number;
  longest: number;
}

function measure(node: Node | undefined, prior: Length): Length {
  switch (node?.type) {
    case "JSXText":
    case "Literal":
    case "TemplateElement": {
      const raw =
        node.type === "TemplateElement" ? cookedOf(node) : stringOf(node);
      const text = raw?.trim().replaceAll(/\s+/g, " ");
      if (!text) {
        return prior;
      }
      const words = text.split(" ").length;
      const line = prior.line + words;
      return {
        words: prior.words + words,
        characters: prior.characters + text.length + (prior.words ? 1 : 0),
        line,
        longest: Math.max(line, prior.longest),
      };
    }
    case "JSXExpressionContainer": {
      return measure(node.expression, prior);
    }
    case "ConditionalExpression":
    case "LogicalExpression": {
      const left =
        node.operator === "&&"
          ? prior
          : measure(node.left ?? node.consequent, prior);
      const right = measure(node.right ?? node.alternate, prior);
      return {
        words: Math.max(left.words, right.words),
        characters: Math.max(left.characters, right.characters),
        line: Math.max(left.line, right.line),
        longest: Math.max(left.longest, right.longest),
      };
    }
    case "JSXElement":
    case "JSXFragment": {
      if (node.openingElement && tagOf(node.openingElement) === "br") {
        return { ...prior, line: 0 };
      }
      return (node.children ?? []).reduce(
        (size, child) => measure(child, size),
        prior,
      );
    }
    case "TemplateLiteral": {
      return (node.quasis ?? []).reduce(
        (total, part) => measure(part, total),
        prior,
      );
    }
    default: {
      return prior;
    }
  }
}

function proseMarker(token: string) {
  return token === "prose" || token === "not-prose";
}

function needsWrap(node: Node, heading: boolean) {
  const size = measure(node, { words: 0, characters: 0, line: 0, longest: 0 });
  return (
    size.longest > SHORT &&
    (heading ||
      (size.words < PROSE_WORDS && size.characters < PROSE_CHARACTERS))
  );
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
        if (
          image ||
          !opening ||
          !(heading || tag === "p") ||
          !needsWrap(node, heading)
        ) {
          return;
        }
        const own = read(opening);
        let prose = own?.find(proseMarker);
        if (
          !own ||
          styleSets(opening, WRAP_STYLES) ||
          own.some((utility) => SETTLED.test(utility)) ||
          holders(opening).some((holder) => {
            const outer = read(holder);
            prose ??= outer?.find(proseMarker);
            return (
              !outer ||
              styleSets(holder, WRAP_STYLES) ||
              outer.some((utility) => INHERITED.test(utility))
            );
          }) ||
          (!heading && prose === "prose") ||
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
