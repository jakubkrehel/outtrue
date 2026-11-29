import {
  elementName,
  elementOf,
  type Node,
  rootOf,
  valueNode,
} from "../lib/ast.ts";
import {
  classAttribute,
  classStrings,
  tokensOf,
  variantOf,
} from "../lib/classes.ts";
import { importedFrom } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

const VARIANT = /(?:^|:)(?:\[((?:[^[\]]|\[[^\]]*\])*)\]|\*{1,2})(?=:)/g;

const NESTED = /\[[^[\]]*\]|\([^()]*\)/g;

const COMBINATOR = /[_>+~]/;

function flattened(selector: string): string {
  const flat = selector.replaceAll(NESTED, "");
  return flat === selector ? flat : flattened(flat);
}

// [&:hover] and [&[data-open]] style the element itself. A combinator reaches past it.
function reachesIn(variant: string) {
  return [...variant.matchAll(VARIANT)].some(([, selector]) => {
    if (selector === undefined) {
      return true;
    }
    // An escaped character, such as the underscore in is\_active, is part of a name.
    const unescaped = flattened(selector).replaceAll(/\\./g, "");
    return selector.includes("&") && COMBINATOR.test(unescaped);
  });
}

export const noReachInSelectors = ratcheted<{
  primitives?: string[];
}>(
  {
    alias: { additionalProperties: { type: "string" }, type: "object" },
    primitives: { items: { type: "string" }, type: "array" },
  },
  (file, { primitives: configured }, report, { alias, components }) => {
    const primitives = configured ?? [components];
    const { collect, sources } = importedFrom(primitives, file, alias);
    return {
      ImportDeclaration: collect,
      JSXOpeningElement(node: Node) {
        const element = elementOf(node);
        const source = sources.get(rootOf(element) ?? "");
        const attribute = classAttribute(node);
        if (!(source && attribute)) {
          return;
        }
        for (const { node: origin, text } of classStrings(
          valueNode(attribute),
        )) {
          for (const token of tokensOf(text)) {
            if (reachesIn(variantOf(token))) {
              report({
                message: `${token} on <${elementName(element)}> styles the inside of the component from outside. Add a prop or a variant in ${source}.`,
                node: origin,
              });
            }
          }
        }
      },
    };
  },
);
