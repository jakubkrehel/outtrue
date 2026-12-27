import { openingOf } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import {
  isControl,
  controlLayout,
  type ControlLayout,
  lengthOf,
  paddingAt,
} from "../lib/control-layout.ts";
import { attributeOf, describe, isOn } from "../lib/elements.ts";
import { FOCUS_WIDTH, isFocusState, tabIndexOf } from "../lib/focus.ts";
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
    const widths = tokens.filter(
      (token) =>
        isFocusState(token) &&
        /^(?:ring|outline)-(?:\d+|\[[\d.]+px\])$/.test(utilityOf(token)),
    );
    const [width] = widths;
    if (!width || widths.length !== 1 || !FOCUS_WIDTH.test(utilityOf(width)))
      continue;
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

function edges(
  { classes, axis, justify }: ControlLayout,
  first: boolean,
  last: boolean,
  full: boolean,
) {
  const horizontal = axis === "x";
  const vertical = axis === "y";
  const start = justify === "start";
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
    else if (horizontal && last && justify === "end") result.push("e");
  }
  if (clips(classes, "y") && axis) {
    if (vertical && first && start) result.push("t");
    if (vertical && last && justify === "end") result.push("b");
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
      const parent = node.parent?.parent;
      const holder = parent && openingOf(parent);
      if (!holder) return;
      const layout = controlLayout(holder, functions);
      if (!layout || layout.display === "inline") return;
      const { children, classes } = layout;
      if (
        !classes.some((token) => token.startsWith("overflow-")) ||
        classes.some(
          (token) =>
            /^(?:focus-within:|before:|after:|overflow-clip-margin|indent-)/.test(
              token,
            ) ||
            (variantsOf(token).length && utilityOf(token).startsWith("text-")),
        )
      )
        return;
      const tokens = children.find((child) => child.node === node)?.classes;
      if (
        !tokens ||
        tokens.some((token) =>
          /^(?:m[xytrblse]?-|self-|top-|bottom-|start-|end-|left-|right-|inset-)/.test(
            utilityOf(token),
          ),
        )
      )
        return;
      const focus = extent(tokens);
      if (!focus) return;
      const widths = tokens.filter((token) =>
        /^(?:(?:min-|max-)?w-|size-)/.test(utilityOf(token)),
      );
      for (const edge of edges(
        layout,
        children[0]?.node === node,
        children.at(-1)?.node === node,
        widths.length === 1 && widths[0] === "w-full",
      )) {
        const room = paddingAt(layout, edge, spacing);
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
