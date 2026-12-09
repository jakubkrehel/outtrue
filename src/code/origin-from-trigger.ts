import {
  elementOf,
  nameOf,
  type Node,
  rootOf,
  type Visitor,
} from "../lib/ast.ts";
import { CLASS_FUNCTIONS, utilityOf, variantsOf } from "../lib/classes.ts";
import { attributeOf, describe, writtenClasses } from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const ANCHORED =
  /^(Popover|Tooltip|Select|HoverCard|PreviewCard|Combobox|Autocomplete|Menubar|(?:Dropdown|Context)?Menu)(?:Primitive)?$/;

const SCALES = /^(?:scale-|zoom-(?:in|out))/;

export const originFromTrigger = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ options: { functions }, report }): Visitor => ({
    JSXOpeningElement(node: Node) {
      const element = elementOf(node);
      const part = nameOf(element?.property);
      const [, root] = ANCHORED.exec(rootOf(element) ?? "") ?? [];
      const classes = writtenClasses(node, functions);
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
  }),
);
