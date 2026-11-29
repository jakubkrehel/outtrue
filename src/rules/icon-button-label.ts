import {
  attributeName,
  cookedOf,
  elementName,
  elementOf,
  type Node,
  rootOf,
  stringAttribute,
  valueNode,
} from "../lib/ast.ts";
import { importedFrom } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

const INTERACTIVE = new Set(["a", "button", "summary"]);

function isSilent(opening: Node) {
  const hidden = (opening.attributes ?? []).find(
    (attribute) => attributeName(attribute) === "aria-hidden",
  );
  if (hidden) {
    const held = valueNode(hidden);
    const value =
      held?.type === "JSXExpressionContainer" ? held.expression : held;
    const exposed =
      value?.type === "Literal" &&
      (value.value === false || value.value === "false");
    if (!exposed) {
      return true;
    }
  }
  const as = stringAttribute(opening, "as");
  return typeof as === "string" && !INTERACTIVE.has(as);
}

// A label with no text names nothing, so aria-label="" is the same as no label.
function isEmpty(attribute: Node) {
  const held = valueNode(attribute);
  const value =
    held?.type === "JSXExpressionContainer" ? held.expression : held;
  if (value === undefined || value === null) {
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

export const iconButtonLabel = ratcheted<{
  components?: string[];
  icons?: string;
  labels?: string[];
  libraries?: string[];
}>(
  {
    components: { items: { type: "string" }, type: "array" },
    icons: { type: "string" },
    labels: { items: { type: "string" }, type: "array" },
    libraries: { items: { type: "string" }, type: "array" },
  },
  (
    file,
    {
      components = ["Button"],
      icons = "^Icon|Icon$|^svg$",
      labels = ["aria-label", "aria-labelledby"],
      libraries = [
        "lucide-react",
        "@heroicons/react",
        "@phosphor-icons/react",
        "@radix-ui/react-icons",
        "@tabler/icons-react",
        "@remixicon/react",
        "react-icons",
      ],
    },
    report,
    { alias },
  ) => {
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
        const attributes = opening.attributes ?? [];
        const given = attributes.filter((attribute) =>
          labels.includes(attributeName(attribute) ?? ""),
        );
        if (
          attributes.some(
            (attribute) => attribute.type === "JSXSpreadAttribute",
          ) ||
          given.some((attribute) => !isEmpty(attribute))
        ) {
          return;
        }
        const content = (node.children ?? []).filter(
          (child) =>
            !(
              child.type === "JSXText" &&
              typeof child.value === "string" &&
              child.value.trim() === ""
            ),
        );
        const iconOnly =
          content.length > 0 &&
          content.every(
            (child) =>
              child.type === "JSXElement" &&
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
