import {
  attributeName,
  elementName,
  elementOf,
  innerRange,
  type Node,
} from "../lib/ast.ts";
import { importSites } from "../lib/imports.ts";
import { map } from "../lib/options.ts";
import { markupRule } from "../lib/template.ts";

export const noDeprecated = markupRule(
  { components: map({}), imports: map({}), props: map({}) },
  ({ options: { components, imports, props }, report }) => ({
    ...importSites((from, node) => {
      const { source } = node;
      const replacement = Object.hasOwn(imports, from)
        ? imports[from]
        : undefined;
      if (!(source && replacement)) {
        return;
      }
      const inner = innerRange(source, from);
      report({
        fix: inner
          ? (fixer) => {
              const [start, end] = inner;
              return /['"\\\r\n]/.test(replacement)
                ? fixer.replaceTextRange(
                    [start - 1, end + 1],
                    JSON.stringify(replacement),
                  )
                : fixer.replaceTextRange([...inner], replacement);
            }
          : undefined,
        message: `${from} is deprecated. Import from ${replacement}.`,
        node: source,
      });
    }),
    JSXOpeningElement(node: Node) {
      const name = elementName(elementOf(node));
      const component = Object.hasOwn(components, name)
        ? components[name]
        : undefined;
      if (component) {
        report({
          message: `<${name}> is deprecated. Use ${component}.`,
          node,
        });
      }
      for (const attribute of node.attributes ?? []) {
        const prop = attributeName(attribute);
        const replacement = prop ? props[`${name}.${prop}`] : null;
        if (replacement) {
          report({
            message: `${prop} on <${name}> is deprecated. Use ${replacement}.`,
            node: attribute,
          });
        }
      }
    },
  }),
);
