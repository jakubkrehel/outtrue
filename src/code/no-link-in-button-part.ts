import {
  elementName,
  elementOf,
  nameOf,
  type Node,
  rootOf,
  type Visitor,
} from "../lib/ast.ts";
import { attributeOf, expressionOf } from "../lib/elements.ts";
import { isFrom, localsOf, sourceOf } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const noLinkInButtonPart = ratcheted(
  {
    components: list([]),
    libraries: list(["@base-ui/react", "@base-ui-components/react"]),
    links: list(["a", "Link"]),
    parts: list(["Close"]),
  },
  ({ options: { components, libraries, links, parts }, report }): Visitor => {
    const imported = new Set<string>();
    return {
      ImportDeclaration(node: Node) {
        if (isFrom(sourceOf(node) ?? "", libraries)) {
          for (const local of localsOf(node)) {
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
