import { type Node, type Visitor } from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import {
  attributeOf,
  certainClasses,
  expressionOf,
  FIELDS,
  holders,
  styleSets,
  tagOf,
  textOf,
  TYPED_INPUTS,
} from "../lib/elements.ts";
import { fontSizeOf, fontSizes } from "../lib/font-size.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const SIZE_NAME = /text-(?:\[[^\]]*\]|[a-z\d]+(?:-[a-z\d]+)*)/;

const UNFOCUSED = ["disabled", "readOnly"];

const FONT_STYLES = new Set(["font", "fontSize"]);

const BREAKPOINT = /^(?:sm|md|lg|xl|2xl)$/;

const DISPLAY =
  /^(?:block|contents|flex|flow-root|grid|hidden|inline|inline-block|inline-flex|inline-grid|inline-table|list-item|table(?:-.+)?)$/;

function hiddenWhenSmall(classes: string[] | null) {
  const displays = (classes ?? []).filter((token) =>
    DISPLAY.test(utilityOf(token)),
  );
  return displays.some((token) => {
    const variants = variantsOf(token);
    if (utilityOf(token) !== "hidden" || variants.length > 1) {
      return false;
    }
    const [variant] = variants;
    return variant === undefined
      ? displays.every(
          (other) =>
            other === token || BREAKPOINT.test(variantsOf(other).join(":")),
        )
      : variant.startsWith("max-") && BREAKPOINT.test(variant.slice(4));
  });
}

function always(attribute: Node | undefined) {
  const held = expressionOf(attribute);
  return (
    attribute !== undefined &&
    (held === undefined || (held.type === "Literal" && held.value === true))
  );
}

function sixteen(sizes: Map<string, number>) {
  if ((sizes.get("base") ?? 0) >= 16) {
    return "text-base";
  }
  const [name] = [...sizes].find(([, size]) => size === 16) ?? [];
  return name === undefined ? "text-[16px]" : `text-${name}`;
}

export const input16pxOnMobile = ratcheted(
  { functions: list(CLASS_FUNCTIONS), theme: list() },
  ({ file, options: { functions, theme }, project, report }): Visitor => {
    const sizes = fontSizes(project, theme, file);
    return {
      JSXOpeningElement(node: Node) {
        const tag = tagOf(node) ?? "";
        const type = attributeOf(node, "type");
        const classes = certainClasses(node, functions);
        if (
          !FIELDS.has(tag) ||
          !classes ||
          (tag === "input" && type && !TYPED_INPUTS.has(textOf(type) ?? "")) ||
          UNFOCUSED.some((name) => always(attributeOf(node, name))) ||
          styleSets(node, FONT_STYLES) ||
          [node, ...holders(node)].some((opening) =>
            hiddenWhenSmall(certainClasses(opening, functions)),
          )
        ) {
          return;
        }
        const written = classes.filter((token) =>
          Number.isFinite(fontSizeOf(utilityOf(token), sizes)),
        );
        const [token, ...others] = written.filter(
          (candidate) => variantsOf(candidate).length === 0,
        );
        const size = token ? fontSizeOf(utilityOf(token), sizes) : Number.NaN;
        if (
          !token ||
          others.length > 0 ||
          !(size < 16) ||
          written.some((candidate) =>
            variantsOf(candidate).some((variant) =>
              /^(?:max-|pointer-)/.test(variant),
            ),
          )
        ) {
          return;
        }
        const base = token.replace(SIZE_NAME, sixteen(sizes));
        const fix = written.some(
          (candidate) => variantsOf(candidate).join(":") === "sm",
        )
          ? `${base} in place of ${token}`
          : `${base} sm:${token}`;
        report({
          message: `${token} makes this <${tag}> ${size}px, and iOS Safari zooms the page when a focused field is under 16px. Write ${fix}, which keeps 16px on small screens.`,
          node,
        });
      },
    };
  },
);
