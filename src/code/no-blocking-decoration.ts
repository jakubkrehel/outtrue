import { attributeName, type Node, openingOf } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import { isControl, layoutClasses, siblingsOf } from "../lib/control-layout.ts";
import {
  attributeOf,
  childElements,
  describe,
  expressionOf,
  isOn,
  tagOf,
  textOf,
} from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { markupRule } from "../lib/template.ts";

function decoration(node: Node, functions: string[]) {
  const name = tagOf(node);
  if (
    (name !== "div" && name !== "span") ||
    !node.parent ||
    childElements(node.parent)?.length !== 0 ||
    node.attributes?.some(
      (attr) =>
        !/^(?:aria-hidden|class|className)$/.test(attributeName(attr) ?? ""),
    )
  )
    return false;
  const tokens = layoutClasses(node, functions);
  if (!tokens?.includes("absolute") || !tokens.includes("inset-0"))
    return false;
  if (
    tokens.some(
      (token) =>
        /^(?:pointer-events-|cursor-|touch-|size-|[wh]-|max-|m[xytrblse]?-|top-|bottom-|left-|right-|start-|end-|fixed|relative|sticky|static|clip-)/.test(
          utilityOf(token),
        ) ||
        (token !== "inset-0" && utilityOf(token).startsWith("inset-")) ||
        (utilityOf(token).startsWith("z-") && !/^z-\d+$/.test(token)),
    )
  )
    return false;
  const hidden = attributeOf(node, "aria-hidden");
  return (
    (isOn(hidden) &&
      (textOf(hidden) === "true" ||
        expressionOf(hidden)?.value === true ||
        !hidden?.value)) ||
    tokens.some((token) =>
      /^(?:bg-(?:linear|gradient|radial|conic)-|bg-[\w-]+\/\d+$|from-|via-|to-|blur-|shadow-|ring-)/.test(
        token,
      ),
    )
  );
}

export const noBlockingDecoration = markupRule(
  { functions: list(CLASS_FUNCTIONS) },
  ({ options: { functions }, report }) => ({
    JSXOpeningElement(node) {
      const parent = node.parent?.parent;
      const holder = parent && openingOf(parent);
      if (
        !holder ||
        !parent ||
        !decoration(node, functions) ||
        !/^(?:div|section|article|header|footer|nav|li|span|form|aside|main)$/.test(
          tagOf(holder) ?? "",
        ) ||
        holder.attributes?.some((attr) =>
          /^on/i.test(attributeName(attr) ?? ""),
        )
      )
        return;
      const classes = layoutClasses(holder, functions);
      if (
        !classes?.some((token) =>
          /^(?:relative|absolute|fixed|sticky)$/.test(token),
        ) ||
        classes.some(
          (token) =>
            utilityOf(token).startsWith("pointer-events-") ||
            (variantsOf(token).length > 0 && utilityOf(token) === "static"),
        )
      )
        return;
      const siblings = siblingsOf(parent);
      if (!siblings || siblings.at(-1) !== node) return;
      const control = siblings.find((sibling) => {
        if (!isControl(sibling) || isOn(attributeOf(sibling, "disabled")))
          return false;
        const tokens = layoutClasses(sibling, functions);
        return (
          tokens &&
          !tokens.some((token) =>
            /^(?:z-|pointer-events-|absolute|fixed|sticky|inset-|top-|bottom-|left-|right-)/.test(
              utilityOf(token),
            ),
          )
        );
      });
      if (control) {
        report({
          message: `This absolute inset-0 layer covers ${describe(control)}. Add pointer-events-none to ${describe(node)} so clicks reach the control.`,
          node,
        });
      }
    },
  }),
);
