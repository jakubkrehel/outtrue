import { type Node, valueNode } from "./ast.ts";
import {
  classAttribute,
  classStrings,
  constantsOf,
  tokensOf,
} from "./classes.ts";

export function visibleTokens(opening: Node, functions?: string[]) {
  return classStrings(
    valueNode(classAttribute(opening)),
    constantsOf(opening),
    functions,
  ).flatMap(({ text }) => tokensOf(text));
}
