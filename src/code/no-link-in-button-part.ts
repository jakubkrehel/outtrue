import {
  elementName,
  elementOf,
  nameOf,
  type Node,
  rootOf,
} from "../lib/ast.ts";
import { attributeOf, expressionOf } from "../lib/elements.ts";
import { isFrom } from "../lib/paths.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

export const noLinkInButtonPart = ratcheted<{
  components?: string[];
  libraries?: string[];
  links?: string[];
  parts?: string[];
}>(
  {
    components: { items: { type: "string" }, type: "array" },
    libraries: { items: { type: "string" }, type: "array" },
    links: { items: { type: "string" }, type: "array" },
    parts: { items: { type: "string" }, type: "array" },
  },
  (
    _file,
    {
      components = [],
      libraries = ["@base-ui/react", "@base-ui-components/react"],
      links = ["a", "Link"],
      parts = ["Close"],
    },
    report,
  ): Visitor => {
    const imported = new Set<string>();
    return {
      ImportDeclaration(node: Node) {
        const source = node.source?.value;
        if (typeof source !== "string" || !isFrom(source, libraries)) {
          return;
        }
        for (const specifier of node.specifiers ?? []) {
          const local = nameOf(specifier.local);
          if (local) {
            imported.add(local);
          }
        }
      },
      JSXOpeningElement(node: Node) {
        const element = elementOf(node);
        const name = elementName(element);
        const isPart =
          element?.type === "JSXMemberExpression" &&
          imported.has(rootOf(element) ?? "") &&
          parts.includes(nameOf(element.property) ?? "");
        const rendered = expressionOf(attributeOf(node, "render"));
        const link = elementName(
          rendered?.openingElement
            ? elementOf(rendered.openingElement)
            : undefined,
        );
        if ((isPart || components.includes(name)) && links.includes(link)) {
          report({
            message: `<${name}> is a button, so rendering it as <${link}> announces the link as a button. Render <${link}> on its own and do the button's work in its onClick.`,
            node,
          });
        }
      },
    };
  },
);
