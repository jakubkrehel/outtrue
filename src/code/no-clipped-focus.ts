import { type Node, openingOf } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import {
  isControl,
  layoutClasses,
  lengthOf,
  siblingsOf,
} from "../lib/control-layout.ts";
import { attributeOf, describe, isOn, tagOf } from "../lib/elements.ts";
import { displayOf, isFlex } from "../lib/flex.ts";
import { tabIndexOf } from "../lib/focus.ts";
import { list, number } from "../lib/options.ts";
import { markupRule } from "../lib/template.ts";

function extent(classes: string[]) {
  for (const kind of ["outline", "ring"]) {
    const tokens = classes.filter((token) => utilityOf(token).startsWith(kind));
    if (
      tokens.some(
        (token) =>
          variantsOf(token).some(
            (part) => part !== "focus" && part !== "focus-visible",
          ) || /-(?:inset|none|hidden|transparent)$/.test(token),
      )
    )
      continue;
    const widths = tokens.filter((token) =>
      /^(?:focus|focus-visible):(?:ring|outline)-(?:\d+|\[[\d.]+px\])$/.test(
        token,
      ),
    );
    const [width] = widths;
    if (!width || widths.length !== 1) continue;
    const offsets = tokens.filter((token) =>
      utilityOf(token).startsWith(kind + "-offset-"),
    );
    if (offsets.length > 1) continue;
    const offset =
      offsets[0]?.replace(
        /^(?:focus(?:-visible)?:)?-?(?:outline|ring)-offset-/,
        "",
      ) ?? "0";
    const sign = /(?:^|:)-outline/.test(offsets[0] ?? "") ? -1 : 1;
    const reach =
      lengthOf(utilityOf(width).slice(kind.length + 1), 1) +
      sign * lengthOf(offset, 1);
    if (reach > 0) return { width, reach };
  }
  return null;
}

function clips(classes: string[], axis: string) {
  const values = classes.filter(
    (token) =>
      utilityOf(token).startsWith("overflow-") &&
      !utilityOf(token).startsWith(
        axis === "x" ? "overflow-y-" : "overflow-x-",
      ),
  );
  return (
    values.length === 1 &&
    /^overflow-(?:[xy]-)?(?:hidden|clip)$/.test(values[0] ?? "")
  );
}

function padding(classes: string[], edge: string, spacing: number) {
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

function edges(
  parent: Node,
  classes: string[],
  first: boolean,
  last: boolean,
  full: boolean,
) {
  const display = displayOf(parent, classes);
  const flex = isFlex(display);
  const column = classes.includes("flex-col");
  const horizontal = flex && !column;
  const vertical = flex && column;
  const start = !classes.some((token) => /^justify-(?!start)/.test(token));
  const crossStart = !classes.some((token) =>
    /^items-(?!start|stretch)/.test(token),
  );
  const inlineStart = !classes.some((token) =>
    /^text-(?:center|end|right)/.test(token),
  );
  const result = [];
  if (clips(classes, "x")) {
    if (full && !horizontal && first && last) result.push("s", "e");
    else if (
      vertical ? crossStart : first && (horizontal ? start : inlineStart)
    )
      result.push("s");
    else if (horizontal && last && classes.includes("justify-end"))
      result.push("e");
  }
  if (clips(classes, "y") && flex) {
    if (vertical && first && start) result.push("t");
    if (vertical && last && classes.includes("justify-end")) result.push("b");
    if (horizontal && crossStart) result.push("t");
  }
  return result;
}

export const noClippedFocus = markupRule(
  { functions: list(CLASS_FUNCTIONS), spacing: number(4) },
  ({ options: { functions, spacing }, report }) => ({
    JSXOpeningElement(node) {
      const tabIndex = tabIndexOf(node);
      if (
        !isControl(node) ||
        spacing <= 0 ||
        isOn(attributeOf(node, "disabled")) ||
        tabIndex === null ||
        (tabIndex !== undefined && tabIndex < 0)
      )
        return;
      const tokens = layoutClasses(node, functions);
      if (
        !tokens ||
        tokens.some((token) =>
          /^(?:m[xytrblse]?-|absolute|fixed|sticky|self-|order-|top-|bottom-|start-|end-|left-|right-|inset-)/.test(
            utilityOf(token),
          ),
        )
      )
        return;
      const focus = extent(tokens);
      const parent = node.parent?.parent;
      const holder = parent && openingOf(parent);
      if (!focus || !holder || !parent || !tagOf(holder)) return;
      const classes = layoutClasses(holder, functions);
      if (
        !classes ||
        displayOf(holder, classes) === "inline" ||
        !classes.some((token) => token.startsWith("overflow-")) ||
        classes.some(
          (token) =>
            /^(?:grid|inline-grid|flex-wrap|flex-.*reverse|place-|space-|focus-within:|before:|after:|overflow-clip-margin|indent-)/.test(
              token,
            ) ||
            (variantsOf(token).length &&
              /^(?:flex|justify-|items-|grid|block|text-)/.test(
                utilityOf(token),
              )),
        )
      )
        return;
      const children = siblingsOf(parent);
      if (!children) return;
      for (const edge of edges(
        holder,
        classes,
        children[0] === node,
        children.at(-1) === node,
        tokens.includes("w-full"),
      )) {
        const room = padding(classes, edge, spacing);
        if (room !== null && room < focus.reach) {
          report({
            message: `${focus.width} extends ${focus.reach}px outside ${describe(node)}, but ${describe(holder)} clips it after ${room}px. Leave at least ${focus.reach}px of padding on the clipping edge or draw the focus indicator inside the control.`,
            node,
          });
          return;
        }
      }
    },
  }),
);
