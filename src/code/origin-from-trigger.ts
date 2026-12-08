import { elementOf, nameOf, type Node, rootOf } from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  moduleConstants,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import { attributeOf, describe, writtenClasses } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const ANCHORED =
  /^(Popover|Tooltip|Select|HoverCard|PreviewCard|Combobox|Autocomplete|Menubar|(?:Dropdown|Context)?Menu)(?:Primitive)?$/;

const SCALES = /^(?:scale-|zoom-(?:in|out))/;

export const originFromTrigger = ratcheted<{ functions?: string[] }>(
  { functions: { items: { type: "string" }, type: "array" } },
  (_file, { functions = CLASS_FUNCTIONS }, report): Visitor => {
    let constants = new Map<string, Node>();
    return {
      JSXOpeningElement(node: Node) {
        const element = elementOf(node);
        const part = nameOf(element?.property);
        const [, root] = ANCHORED.exec(rootOf(element) ?? "") ?? [];
        const classes = writtenClasses(node, constants, functions);
        if (
          !root ||
          !classes ||
          (part !== "Popup" && part !== "Content") ||
          attributeOf(node, "style")
        ) {
          return;
        }
        const scaled = classes.find(
          (token) =>
            variantsOf(token).length > 0 && SCALES.test(utilityOf(token)),
        );
        if (
          !scaled ||
          classes.some((token) => utilityOf(token).startsWith("origin-"))
        ) {
          return;
        }
        const name = root.replaceAll(/(?<=[a-z])(?=[A-Z])/g, "-").toLowerCase();
        const origin =
          part === "Popup"
            ? "--transform-origin"
            : `--radix-${name}-content-transform-origin`;
        report({
          message: `${describe(node)} has ${scaled} and no origin, so it scales from its own center and not from what opened it. Add origin-(${origin}).`,
          node,
        });
      },
      Program(program: Node) {
        constants = moduleConstants(program);
      },
    };
  },
);
