import {
  attributeName,
  elementOf,
  nameOf,
  type Node,
  stringAttribute,
  valueNode,
} from "../lib/ast.ts";
import {
  classAttribute,
  classStrings,
  tokensOf,
  utilityOf,
} from "../lib/classes.ts";
import { isUnder, primitivesByName } from "../lib/paths.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const ELEMENTS: Record<string, string> = {
  button: "Button",
  input: "Input",
  "input[type=checkbox]": "Checkbox",
  "input[type=file]": "",
  "input[type=hidden]": "",
  "input[type=radio]": "Radio",
  "input[type=range]": "Slider",
  textarea: "Textarea",
};

const TEXT_INPUTS = new Set([
  "date",
  "datetime-local",
  "email",
  "month",
  "number",
  "password",
  "search",
  "tel",
  "text",
  "time",
  "url",
  "week",
]);

const OVERLAY = "Dialog";

export const noRebuiltPrimitives = ratcheted<{
  elements?: Record<string, string>;
  overlay?: string;
  primitives?: string[];
}>(
  {
    elements: { additionalProperties: { type: "string" }, type: "object" },
    overlay: { type: "string" },
    primitives: { items: { type: "string" }, type: "array" },
  },
  (
    file,
    { elements, overlay, primitives: configured },
    report,
    { designSystem, root: cwd },
  ): Visitor => {
    const primitives = configured ?? [designSystem];
    if (isUnder(file, primitives)) {
      return {};
    }
    const existing = primitivesByName(cwd, primitives);
    const exists = (component: string) =>
      component === "" || existing.has(component.toLowerCase());
    const replacements =
      elements ??
      Object.fromEntries(
        Object.entries(ELEMENTS).filter(([, component]) => exists(component)),
      );
    const layer = overlay ?? (exists(OVERLAY) ? OVERLAY : "");
    return {
      JSXOpeningElement(node: Node) {
        const tag = nameOf(elementOf(node));
        if (!tag || tag !== tag.toLowerCase()) {
          return;
        }
        const hidden =
          tag === "input" &&
          (node.attributes ?? []).some(
            (attribute) => attributeName(attribute) === "hidden",
          );
        const type = hidden ? "hidden" : stringAttribute(node, "type");
        const typed =
          type === null ? undefined : replacements[`${tag}[type=${type}]`];
        const untyped =
          !elements &&
          tag === "input" &&
          type !== null &&
          !TEXT_INPUTS.has(type)
            ? undefined
            : replacements[tag];
        const replacement = typed ?? untyped;
        if (replacement) {
          report({
            message: `<${tag}> rebuilds a primitive the design system already has. Use ${replacement}.`,
            node,
          });
        }
        const attribute = classAttribute(node);
        if (!(layer && attribute) || tag === "output") {
          return;
        }
        const utilities = new Set(
          classStrings(valueNode(attribute)).flatMap(({ text }) =>
            tokensOf(text).map(utilityOf),
          ),
        );
        const decorative =
          utilities.has("pointer-events-none") ||
          (node.attributes ?? []).some(
            (candidate) => attributeName(candidate) === "aria-hidden",
          );
        if (utilities.has("fixed") && utilities.has("inset-0") && !decorative) {
          report({
            message: `fixed inset-0 on <${tag}> builds an overlay by hand. Use ${layer}.`,
            node: attribute,
          });
        }
      },
    };
  },
);
