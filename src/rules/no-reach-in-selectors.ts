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
  variantsOf,
} from "../lib/classes.ts";
import { importedFrom } from "../lib/imports.ts";
import { folders } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const NESTED = /\[[^[\]]*\]|\([^()]*\)/g;

const COMBINATOR = /[_>+~]/;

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
  const combinator = COMBINATOR.exec(selector.slice(self + 1))?.[0];
  return self !== -1 && (combinator === "_" || combinator === ">");
}

export const noReachInSelectors = ratcheted(
  { primitives: folders("design-system/components") },
  ({ file, options: { primitives }, project: { alias }, report }) => {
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
