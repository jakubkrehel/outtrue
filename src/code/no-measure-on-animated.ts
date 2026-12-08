import { mentions, nameOf, type Node, valueNode } from "../lib/ast.ts";
import { attributeOf, describe, expressionOf, keyOf } from "../lib/elements.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const SIZES = new Set(["height", "width"]);

function boundNames(pattern: Node | null | undefined) {
  if (pattern?.type === "ObjectPattern") {
    return (pattern.properties ?? []).flatMap((property) => {
      const name = nameOf(valueNode(property));
      return name ? [name] : [];
    });
  }
  const name = nameOf(pattern ?? undefined);
  return name ? [name] : [];
}

export const noMeasureOnAnimated = ratcheted<Record<string, never>>(
  {},
  (_file, _options, report): Visitor => {
    const measured = new Map<string, Set<string>>();
    return {
      JSXOpeningElement(node: Node) {
        const ref = attributeOf(node, "ref");
        const bounds = measured.get(nameOf(expressionOf(ref)) ?? "");
        if (!ref || !bounds) {
          return;
        }
        for (const name of ["animate", "style"]) {
          const target = expressionOf(attributeOf(node, name));
          const sized =
            target?.type === "ObjectExpression" &&
            (target.properties ?? []).find(
              (property) =>
                SIZES.has(keyOf(property) ?? "") &&
                mentions(valueNode(property), bounds),
            );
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
      VariableDeclarator(node: Node) {
        const [ref, bounds] = node.id?.elements ?? [];
        const name = nameOf(ref ?? undefined);
        if (
          node.id?.type === "ArrayPattern" &&
          name &&
          node.init?.type === "CallExpression" &&
          nameOf(node.init.callee) === "useMeasure"
        ) {
          measured.set(name, new Set(boundNames(bounds)));
        }
      },
    };
  },
);
