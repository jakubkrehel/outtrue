import {
  attributeName,
  cookedOf,
  elementName,
  elementOf,
  type Node,
  rootOf,
} from "../lib/ast.ts";
import {
  attributeOf,
  childElements,
  expressionOf,
  hasSpread,
  NAMING,
  textOf,
} from "../lib/elements.ts";
import { importedFrom } from "../lib/imports.ts";
import { list, string } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const INTERACTIVE = new Set(["a", "button", "summary"]);

function isSilent(opening: Node) {
  const hidden = attributeOf(opening, "aria-hidden");
  const value = expressionOf(hidden);
  const exposed =
    value?.type === "Literal" &&
    (value.value === false || value.value === "false");
  const as = textOf(attributeOf(opening, "as"));
  return (hidden && !exposed) || (as !== null && !INTERACTIVE.has(as));
}

function isEmpty(attribute: Node) {
  const value = expressionOf(attribute);
  if (!value) {
    return true;
  }
  if (value.type === "Literal") {
    return typeof value.value !== "string" || value.value.trim() === "";
  }
  if (value.type === "TemplateLiteral" && !value.expressions?.length) {
    return (value.quasis ?? []).every(
      (quasi) => (cookedOf(quasi) ?? "").trim() === "",
    );
  }
  return false;
}

export const iconButtonLabel = ratcheted(
  {
    components: list(["Button"]),
    icons: string("^Icon|Icon$|^svg$"),
    labels: list(NAMING),
    libraries: list([
      "lucide-react",
      "@heroicons/react",
      "@phosphor-icons/react",
      "@radix-ui/react-icons",
      "@tabler/icons-react",
      "@remixicon/react",
      "react-icons",
    ]),
  },
  ({
    file,
    options: { components, icons, labels, libraries },
    project: { alias },
    report,
  }) => {
    const icon = new RegExp(icons);
    const { collect, sources } = importedFrom(libraries, file, alias);
    const isIcon = (element: Node | undefined) =>
      icon.test(elementName(element)) || sources.has(rootOf(element) ?? "");
    return {
      ImportDeclaration: collect,
      JSXElement(node: Node) {
        const opening = node.openingElement;
        const name = opening ? elementName(elementOf(opening)) : "";
        if (!(opening && components.includes(name)) || isSilent(opening)) {
          return;
        }
        const given = (opening.attributes ?? []).filter((attribute) =>
          labels.includes(attributeName(attribute) ?? ""),
        );
        if (
          hasSpread(opening) ||
          given.some((attribute) => !isEmpty(attribute))
        ) {
          return;
        }
        const content = childElements(node) ?? [];
        const iconOnly =
          content.length > 0 &&
          content.every(
            (child) =>
              child.openingElement !== undefined &&
              isIcon(elementOf(child.openingElement)),
          );
        if (iconOnly) {
          report({
            message:
              given.length > 0
                ? `<${name}> holds only an icon and its ${attributeName(given[0]) ?? "label"} is empty, so a screen reader has nothing to announce. Write the action in the aria-label.`
                : `<${name}> holds only an icon, so a screen reader has nothing to announce. Add an aria-label that names the action.`,
            node: opening,
          });
        }
      },
    };
  },
);
