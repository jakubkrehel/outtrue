import { join } from "node:path";

import {
  cookedOf,
  elementOf,
  nameOf,
  type Node,
  rootOf,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { constantOf, propBinding } from "../lib/bindings.ts";
import {
  CLASS_FUNCTIONS,
  classAttribute,
  tokensOf,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  describe,
  keyOf,
  writtenClasses,
} from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindMajor } from "../lib/tailwind.ts";

const ANCHORED =
  /^(Popover|Tooltip|Select|HoverCard|PreviewCard|Combobox|Autocomplete|Menubar|(?:Dropdown|Context)?Menu)(?:Primitive)?$/;

const PARTS = new Set(["Content", "Popup", "SubContent"]);

const SCALES = /^(?:scale-|zoom-(?:in|out))/;

const ZOOMS = /^zoom-(?:in|out)/;

const ANIMATES = /^animate-(?:in|out)$/;

const ORIGIN = /^(?:origin-|\[transform-origin:)/;

const WRAPPERS = new Set([
  "JSXExpressionContainer",
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
]);

// A primitive should carry its own origin, so a class the caller passes in
// through props is skipped, while anything else it cannot read leaves the
// classes unknown.
function literalClasses(
  node: Node | null | undefined,
  functions: Set<string>,
  open: Set<Node>,
): string[] | null {
  const all = (nodes: (Node | null | undefined)[]) => {
    const tokens: string[] = [];
    for (const child of nodes) {
      const read = literalClasses(child, functions, open);
      if (read === null) {
        return null;
      }
      tokens.push(...read);
    }
    return tokens;
  };
  if (!node) {
    return [];
  }
  if (WRAPPERS.has(node.type)) {
    return literalClasses(node.expression, functions, open);
  }
  switch (node.type) {
    case "Literal": {
      return typeof node.value === "string" ? tokensOf(node.value) : [];
    }
    case "TemplateLiteral": {
      const held = all(node.expressions ?? []);
      return (
        held && [
          ...(node.quasis ?? []).flatMap((quasi) =>
            tokensOf(cookedOf(quasi) ?? ""),
          ),
          ...held,
        ]
      );
    }
    case "CallExpression": {
      return functions.has(nameOf(node.callee) ?? "")
        ? all(node.arguments ?? [])
        : null;
    }
    case "ConditionalExpression": {
      return all([node.consequent, node.alternate]);
    }
    case "LogicalExpression": {
      return all(
        node.operator === "&&" ? [node.right] : [node.left, node.right],
      );
    }
    case "ArrayExpression": {
      return all(node.elements ?? []);
    }
    case "ObjectExpression": {
      const tokens: string[] = [];
      for (const property of node.properties ?? []) {
        const key = keyOf(property);
        if (key === null) {
          return null;
        }
        tokens.push(...tokensOf(key));
      }
      return tokens;
    }
    case "MemberExpression": {
      return propBinding(node) === "prop" ? [] : null;
    }
    case "Identifier": {
      if (nameOf(node) === "undefined" || propBinding(node) === "prop") {
        return [];
      }
      const init = constantOf(node);
      if (!init || open.has(init)) {
        return null;
      }
      open.add(init);
      const read = literalClasses(init, functions, open);
      open.delete(init);
      return read;
    }
    default: {
      return null;
    }
  }
}

function classesOf(opening: Node, functions: string[]) {
  const written = writtenClasses(opening, functions);
  if (written) {
    return written;
  }
  const hidden = (opening.attributes ?? []).some(
    (attribute) =>
      attribute.type === "JSXSpreadAttribute" &&
      propBinding(attribute.argument) !== "props",
  );
  return hidden || attributeOf(opening, "classList")
    ? null
    : literalClasses(
        valueNode(classAttribute(opening)),
        new Set(functions),
        new Set(),
      );
}

export const originFromTrigger = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ file, options: { functions }, project: { root }, report }): Visitor => ({
    JSXOpeningElement(node: Node) {
      const element = elementOf(node);
      const part = nameOf(element?.property) ?? "";
      const [, anchored] = ANCHORED.exec(rootOf(element) ?? "") ?? [];
      if (!anchored || !PARTS.has(part) || attributeOf(node, "style")) {
        return;
      }
      const classes = classesOf(node, functions);
      if (!classes) {
        return;
      }
      const animated = classes.some((token) => ANIMATES.test(utilityOf(token)));
      const scaled = classes.find((token) => {
        const utility = utilityOf(token);
        return (
          SCALES.test(utility) &&
          (variantsOf(token).length > 0 || (animated && ZOOMS.test(utility)))
        );
      });
      const origins = classes.filter((token) => ORIGIN.test(utilityOf(token)));
      const centered =
        origins.length > 0 &&
        origins.every((token) => token === "origin-center");
      if (!scaled || (origins.length > 0 && !centered)) {
        return;
      }
      const name = anchored
        .replaceAll(/(?<=[a-z])(?=[A-Z])/g, "-")
        .toLowerCase();
      const variable =
        part === "Popup"
          ? "--transform-origin"
          : `--radix-${name}-content-transform-origin`;
      const origin =
        (tailwindMajor(join(root, file)) ?? 4) < 4
          ? `origin-[var(${variable})]`
          : `origin-(${variable})`;
      report({
        message: centered
          ? `${describe(node)} has ${scaled} and origin-center, so it scales from its own center and not from what opened it. Write ${origin} in place of origin-center.`
          : `${describe(node)} has ${scaled} and no origin, so it scales from its own center and not from what opened it. Add ${origin}.`,
        node,
      });
    },
  }),
);
