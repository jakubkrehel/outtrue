import {
  elementName,
  elementOf,
  isClassAttribute,
  type Node,
} from "../lib/ast.ts";
import { classStrings, tokensOf, variantsOf } from "../lib/classes.ts";
import { importedFrom } from "../lib/imports.ts";
import { folders } from "../lib/options.ts";
import { importedRoot, markupRule } from "../lib/template.ts";

const NESTED = /\[[^[\]]*\]|\([^()]*\)/g;

const COMBINATOR = /_*[>+~]|_/;

function flattened(selector: string): string {
  const flat = selector.replaceAll(NESTED, (group) =>
    group.includes("&") ? "&" : "",
  );
  return flat === selector ? flat : flattened(flat);
}

function reachesIn(variant: string) {
  if (variant === "*" || variant === "**") {
    return true;
  }
  if (!(variant.startsWith("[") && variant.endsWith("]"))) {
    return false;
  }
  const selector = flattened(variant.slice(1, -1)).replaceAll(/\\./g, "");
  const self = selector.lastIndexOf("&");
  const combinator = COMBINATOR.exec(selector.slice(self + 1))?.[0].at(-1);
  return self !== -1 && (combinator === "_" || combinator === ">");
}

export const noReachInSelectors = markupRule(
  { primitives: folders("design-system/components") },
  ({ file, options: { primitives }, project: { alias }, report }) => {
    const { collect, sources } = importedFrom(primitives, file, alias);
    return {
      ImportDeclaration: collect,
      JSXOpeningElement(node: Node) {
        const element = elementOf(node);
        const source = sources.get(importedRoot(element) ?? "");
        if (!source) {
          return;
        }
        const strings = (node.attributes ?? [])
          .filter(isClassAttribute)
          .flatMap((attribute) => classStrings(attribute));
        for (const { node: origin, text } of strings) {
          for (const token of tokensOf(text)) {
            if (variantsOf(token).some(reachesIn)) {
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
