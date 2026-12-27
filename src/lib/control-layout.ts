import { type Node, openingOf } from "./ast.ts";
import { utilityOf, variantsOf } from "./classes.ts";
import {
  attributeOf,
  certainClasses,
  childElements,
  isMerged,
  isOn,
  tagOf,
  textOf,
} from "./elements.ts";
import { CHILDREN } from "./flex.ts";
import { sizePixels } from "./values.ts";

export function isControl(opening: Node) {
  switch (tagOf(opening)) {
    case "button":
    case "textarea":
    case "select":
      return true;
    case "input":
      return (
        !attributeOf(opening, "type") ||
        (textOf(attributeOf(opening, "type")) ?? "hidden") !== "hidden"
      );
    case "a":
      return isOn(attributeOf(opening, "href"));
    default:
      return false;
  }
}

export function layoutClasses(opening: Node, functions: string[]) {
  if (
    isMerged(opening) ||
    attributeOf(opening, "style") ||
    isOn(attributeOf(opening, "hidden")) ||
    isOn(attributeOf(opening, "inert"))
  )
    return null;
  const classes = certainClasses(opening, functions);
  if (
    !classes ||
    classes.some(
      (token) =>
        /^(?:hidden|invisible|collapse|contents|sr-only|scale-.+|rotate-.+|transform-.+|\[.+:.+\])$/.test(
          utilityOf(token),
        ) ||
        (utilityOf(token).startsWith("translate-") &&
          !/^(?:before|after):/.test(token)) ||
        variantsOf(token).some((part) => CHILDREN.test(part)),
    )
  )
    return null;
  return classes;
}

export function siblingsOf(element: Node) {
  return childElements(element)?.flatMap((child) => openingOf(child) ?? []);
}

export function lengthOf(value: string, spacing: number) {
  return value === "px" ? 1 : sizePixels(value, spacing);
}
