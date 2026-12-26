import {
  elementName,
  elementOf,
  FUNCTIONS,
  nameOf,
  type Node,
  rootOf,
  statementsOf,
  type Visitor,
} from "../lib/ast.ts";
import { attributeOf, expressionOf, hasSpread } from "../lib/elements.ts";
import { isFrom, localsOf, sourceOf } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

function renderedBy(attribute: Node | undefined) {
  const rendered = expressionOf(attribute);
  if (!rendered || !FUNCTIONS.has(rendered.type))
    return rendered?.openingElement;
  const [step, ...rest] = statementsOf(rendered);
  if (rest.length) return undefined;
  return (step?.type === "ReturnStatement" ? step.argument : step)
    ?.openingElement;
}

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
        const rendered = renderedBy(attributeOf(node, "render"));
        const link = elementName(rendered ? elementOf(rendered) : undefined);
        const anchorOnly =
          rendered !== undefined &&
          link === "a" &&
          !attributeOf(rendered, "href") &&
          !hasSpread(rendered);
        if (
          (isPart || components.includes(name)) &&
          links.includes(link) &&
          !anchorOnly
        ) {
          report({
            message: `<${name}> is a button, so rendering it as <${link}> makes one element both a link and a button. Render <${link}> on its own and do the button's work in its onClick.`,
            node,
          });
        }
      },
    };
  },
);
