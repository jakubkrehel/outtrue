import { type Node, valueNode, type Visitor } from "../lib/ast.ts";
import {
  classAttribute,
  classStrings,
  tokensOf,
  utilityOf,
} from "../lib/classes.ts";
import { attributeOf, tagOf, textOf, TYPED_INPUTS } from "../lib/elements.ts";
import { folders, map, string } from "../lib/options.ts";
import { isUnder, primitivesByName } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

const ELEMENTS: Record<string, string> = {
  button: "Button",
  input: "Input",
  "input[type=checkbox]": "Checkbox",
  "input[type=radio]": "Radio",
  "input[type=range]": "Slider",
  textarea: "Textarea",
};

const OVERLAY = "Dialog";

export const noRebuiltPrimitives = ratcheted(
  { elements: map(), overlay: string(), primitives: folders("design-system") },
  ({
    file,
    options: { elements, overlay, primitives },
    project: { root: cwd },
    report,
  }): Visitor => {
    if (isUnder(file, primitives)) {
      return {};
    }
    const existing = primitivesByName(cwd, primitives);
    const exists = (component: string) => existing.has(component.toLowerCase());
    const replacements =
      elements ??
      Object.fromEntries(
        Object.entries(ELEMENTS).filter(([, component]) => exists(component)),
      );
    const layer = overlay ?? (exists(OVERLAY) ? OVERLAY : "");
    return {
      JSXOpeningElement(node: Node) {
        const tag = tagOf(node);
        if (!tag) {
          return;
        }
        const hidden = tag === "input" && attributeOf(node, "hidden");
        const type = hidden ? "hidden" : textOf(attributeOf(node, "type"));
        const typed =
          type === null ? undefined : replacements[`${tag}[type=${type}]`];
        const untyped =
          !elements &&
          tag === "input" &&
          type !== null &&
          !TYPED_INPUTS.has(type)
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
          attributeOf(node, "aria-hidden") !== undefined;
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
