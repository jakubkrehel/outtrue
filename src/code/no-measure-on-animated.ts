import {
  nameOf,
  type Node,
  some,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { bindingOf } from "../lib/bindings.ts";
import { attributeOf, describe, expressionOf, keyOf } from "../lib/elements.ts";
import { ratcheted } from "../lib/ratchet.ts";

const SIZES = new Set(["height", "width"]);

const OWN_SIZE = new Set(["auto", "fit-content", "max-content", "min-content"]);

function measurementOf(ref: Node | undefined) {
  const declarator =
    ref?.type === "Identifier" ? bindingOf(ref)?.declarator : undefined;
  const [first, bounds] = declarator?.id?.elements ?? [];
  return declarator?.id?.type === "ArrayPattern" &&
    nameOf(first ?? undefined) === nameOf(ref) &&
    declarator.init?.type === "CallExpression" &&
    nameOf(declarator.init.callee) === "useMeasure"
    ? { bounds: bounds ?? undefined, declarator }
    : undefined;
}

function isOwnSize(node: Node | null | undefined) {
  return (
    (node?.type === "Literal" &&
      (node.value === null ||
        node.value === false ||
        OWN_SIZE.has(String(node.value)))) ||
    (node?.type === "Identifier" && nameOf(node) === "undefined")
  );
}

export const noMeasureOnAnimated = ratcheted({}, ({ report }): Visitor => ({
  JSXOpeningElement(node: Node) {
    const ref = attributeOf(node, "ref");
    const measurement = measurementOf(expressionOf(ref));
    if (!ref || !measurement) {
      return;
    }
    const { bounds, declarator } = measurement;
    const measured = (identifier: Node) =>
      identifier.type === "Identifier" &&
      bindingOf(identifier)?.declarator === declarator;
    const isSize = (read: Node, size: string) => {
      if (read.type === "MemberExpression") {
        return (
          !read.computed &&
          nameOf(read.property) === size &&
          bounds?.type === "Identifier" &&
          measured(read.object ?? read)
        );
      }
      return (
        bounds?.type === "ObjectPattern" &&
        measured(read) &&
        (bounds.properties ?? []).some((property) => {
          const value = valueNode(property);
          return (
            keyOf(property) === size &&
            nameOf(value?.type === "AssignmentPattern" ? value.left : value) ===
              nameOf(read)
          );
        })
      );
    };
    const freed = (value: Node): boolean => {
      if (value.type === "ConditionalExpression") {
        const blind = !some(value.test ?? value, measured);
        return [value.consequent, value.alternate].some(
          (branch) => branch && (freed(branch) || (blind && isOwnSize(branch))),
        );
      }
      return (
        value.type === "LogicalExpression" &&
        value.operator === "&&" &&
        !some(value.left ?? value, measured)
      );
    };
    for (const name of ["animate", "style"]) {
      const target = expressionOf(attributeOf(node, name));
      const sized =
        target?.type === "ObjectExpression" &&
        (target.properties ?? []).find((property) => {
          const size = keyOf(property) ?? "";
          const value = valueNode(property);
          return (
            SIZES.has(size) &&
            value !== undefined &&
            some(value, (read) => isSize(read, size)) &&
            !freed(value)
          );
        });
      if (sized) {
        const size = keyOf(sized);
        report({
          message: `${describe(node)} is measured by ref and gets its ${size} from that measurement in ${name}, so it measures the ${size} it was just given. Put ref on an inner element and keep ${name} on this one.`,
          node: ref,
        });
        return;
      }
    }
  },
}));
