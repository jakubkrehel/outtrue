import { type Node, openingOf } from "./ast.ts";
import { utilityOf, variantOf, variantsOf } from "./classes.ts";
import {
  attributeOf,
  certainClasses,
  childElements,
  isMerged,
  isOn,
  tagOf,
  textOf,
} from "./elements.ts";
import { CHILDREN, DISPLAYED, displayOf, isColumn, isFlex } from "./flex.ts";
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
  // Keep the sign of negative insets. Only strip Tailwind's important marker.
  return classes.map((token) => {
    if (!token.includes("!")) return token;
    const prefix = variantOf(token);
    return prefix + token.slice(prefix.length).replace(/^!|!$/g, "");
  });
}

export interface LayoutChild {
  node: Node;
  classes: string[];
}

export interface ControlLayout {
  classes: string[];
  display: string;
  axis: "x" | "y" | null;
  justify: "start" | "center" | "end";
  children: LayoutChild[];
}

function uncertainParent(token: string) {
  const utility = utilityOf(token);
  return (
    /^(?:grid|inline-grid|flex-wrap|flex-.*reverse|space-|divide-|place-|items-(?:baseline|end-safe))/.test(
      utility,
    ) ||
    (variantsOf(token).length > 0 &&
      (DISPLAYED.test(utility) ||
        /^(?:flex-|gap-|justify-|items-)/.test(utility)))
  );
}

function uncertainChild(token: string) {
  if (variantsOf(token).some((part) => part === "after" || part === "before"))
    return false;
  return /^(?:order-|col-|row-|absolute$|fixed$|sticky$|m[xytrblse]?-auto$|grow(?:$|-)|flex-(?:\d|auto|\[|\())/.test(
    utilityOf(token),
  );
}

// Keep DOM order and physical adjacency only when the whole row supports it.
// A growing spacer or auto margin can pin controls on either side of it.
export function controlLayout(
  holder: Node,
  functions: string[],
  {
    overlay,
    button,
  }: { overlay?: Node; button?: (node: Node) => boolean } = {},
): ControlLayout | null {
  const elements = holder.parent && childElements(holder.parent);
  if (!elements?.length || !tagOf(holder)) return null;
  const openings = elements.flatMap((child) => openingOf(child) ?? []);
  if (!openings.some((node) => isControl(node) || button?.(node))) return null;
  if (overlay && openings.at(-1) !== overlay) return null;
  const classes = layoutClasses(holder, functions);
  if (!classes || classes.some(uncertainParent)) return null;
  const display = displayOf(holder, classes);
  if (
    classes.filter((token) => DISPLAYED.test(token)).length > 1 ||
    classes.filter((token) => /^flex-(?:row|col)$/.test(token)).length > 1
  )
    return null;
  const axis = isFlex(display) ? (isColumn(classes) ? "y" : "x") : null;
  const [alignment, conflict] = classes.filter((token) =>
    token.startsWith("justify-"),
  );
  const justify = alignment?.slice("justify-".length) ?? "start";
  if (
    conflict ||
    (justify !== "start" && justify !== "end" && justify !== "center")
  )
    return null;

  const children: LayoutChild[] = [];
  for (const node of openings) {
    if (node === overlay) continue;
    if (!tagOf(node) && !button?.(node)) return null;
    const tokens = layoutClasses(node, functions);
    if (!tokens || tokens.some(uncertainChild)) return null;
    children.push({ node, classes: tokens });
  }
  return { classes, display, axis, justify, children };
}

export function lengthOf(value: string, spacing: number) {
  return value === "px" ? 1 : sizePixels(value, spacing);
}

export function gapOf({ classes, axis }: ControlLayout, spacing: number) {
  if (!axis) return null;
  const gaps = classes.filter(
    (token) =>
      token.startsWith("gap-") &&
      !token.startsWith(axis === "x" ? "gap-y-" : "gap-x-"),
  );
  if (gaps.length > 1) return null;
  const gap = lengthOf(gaps[0]?.replace(/^gap-(?:[xy]-)?/, "") ?? "0", spacing);
  return Number.isFinite(gap) ? gap : null;
}

export function paddingAt(
  { classes }: ControlLayout,
  edge: string,
  spacing: number,
) {
  const horizontal = edge === "s" || edge === "e";
  const values = classes.filter((token) => {
    const side = /^p([xysetblr]?)-/.exec(utilityOf(token))?.[1];
    return (
      side === "" ||
      side === edge ||
      side === (horizontal ? "x" : "y") ||
      (horizontal && (side === "l" || side === "r"))
    );
  });
  const [value] = values;
  if (!value) return 0;
  if (values.length > 1 || variantsOf(value).length || /^p[lr]-/.test(value))
    return null;
  return lengthOf(value.slice(value.indexOf("-") + 1), spacing);
}
