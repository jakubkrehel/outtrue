import { type Node, unwrapped, valueNode } from "./ast.ts";
import { classStrings, constantsOf, tokensOf, variantsOf } from "./classes.ts";
import { keyOf } from "./elements.ts";

const ELSEWHERE =
  /^(?:before|after|placeholder|file|marker|selection|first-line|first-letter|backdrop|details-content|\*{1,2}|\[&.*[_>+~].*)$/;

export function boxOf(token: string) {
  return variantsOf(token)
    .filter((variant) => ELSEWHERE.test(variant))
    .join(":");
}

export function statesOf(token: string) {
  return variantsOf(token).filter((variant) => !ELSEWHERE.test(variant));
}

export function toggled(node: Node | null | undefined): string[] {
  switch (node?.type) {
    case "ConditionalExpression":
    case "LogicalExpression": {
      return classStrings(node, constantsOf(node)).flatMap(({ text }) =>
        tokensOf(text),
      );
    }
    case "ObjectExpression": {
      return (node.properties ?? []).flatMap((property) =>
        unwrapped(valueNode(property))?.type === "Literal"
          ? []
          : tokensOf(keyOf(property) ?? ""),
      );
    }
    case "CallExpression": {
      return (node.arguments ?? []).flatMap(toggled);
    }
    case "ArrayExpression": {
      return (node.elements ?? []).flatMap(toggled);
    }
    case "TemplateLiteral": {
      return (node.expressions ?? []).flatMap(toggled);
    }
    case "SvelteAttribute": {
      return toggled(valueNode(node));
    }
    case "SvelteMustacheTag":
    case "VExpressionContainer":
    case "JSXExpressionContainer":
    case "TSAsExpression":
    case "TSSatisfiesExpression": {
      return toggled(node.expression);
    }
    default: {
      return [];
    }
  }
}
