import { nameOf, type Node, type Visitor } from "../lib/ast.ts";
import {
  COMPONENT_NAME,
  isFrom,
  isTypeOnly,
  sourceOf,
} from "../lib/imports.ts";
import { folders, list } from "../lib/options.ts";
import { isUnder } from "../lib/paths.ts";
import { primitivesMissing } from "../lib/primitives-warning.ts";
import { ratcheted } from "../lib/ratchet.ts";

const UNWRAPPED = [
  "@radix-ui/colors",
  "@radix-ui/react-accessible-icon",
  "@radix-ui/react-direction",
  "@radix-ui/react-icons",
  "@radix-ui/react-portal",
  "@radix-ui/react-slot",
  "@radix-ui/react-visually-hidden",
  ...["@base-ui/react", "@base-ui-components/react"].flatMap((library) =>
    ["csp-provider", "direction-provider", "merge-props", "use-render"].map(
      (utility) => `${library}/${utility}`,
    ),
  ),
];

const UTILITIES = new Set([
  "AccessibleIcon",
  "ClientOnly",
  "CSPProvider",
  "Direction",
  "DirectionProvider",
  "EnvironmentProvider",
  "Focusable",
  "FocusTrap",
  "Format",
  "FormatByte",
  "FormatNumber",
  "FormatRelativeTime",
  "FormatTime",
  "I18nProvider",
  "LocaleProvider",
  "Portal",
  "Presence",
  "PresenceProvider",
  "Pressable",
  "RouterProvider",
  "Slot",
  "Slottable",
  "VisuallyHidden",
]);

const CONFIG_FILE = /\.config\.[cm]?[jt]s$/;

function bringsComponent(node: Node) {
  const specifiers = node.specifiers ?? [];
  if (node.type === "ImportExpression" || specifiers.length === 0) {
    return true;
  }
  return specifiers.some((specifier) => {
    if (specifier.importKind === "type") {
      return false;
    }
    if (specifier.type !== "ImportSpecifier") {
      return true;
    }
    const name = nameOf(specifier.imported) ?? "";
    return COMPONENT_NAME.test(name) && !UTILITIES.has(name);
  });
}

export const wrappedLibraries = ratcheted(
  {
    libraries: list([
      "@base-ui/react",
      "@base-ui-components/react",
      "@radix-ui/",
      "radix-ui",
      "@headlessui/react",
      "@ark-ui/react",
      "react-aria-components",
    ]),
    primitives: folders("design-system"),
  },
  ({
    file,
    isTest,
    options: { libraries, primitives },
    project: { alias, root },
    report,
  }): Visitor => {
    if (
      isUnder(file, primitives) ||
      CONFIG_FILE.test(file) ||
      isTest ||
      primitivesMissing(root, primitives, alias)
    ) {
      return {};
    }
    const visit = (node: Node) => {
      const source = sourceOf(node);
      if (source === null || isTypeOnly(node) || !isFrom(source, libraries)) {
        return;
      }
      const utility = UNWRAPPED.find((name) => isFrom(source, [name]));
      if (utility ? libraries.includes(utility) : bringsComponent(node)) {
        report({
          message: `${source} is a library the design system wraps. Import the primitive from ${primitives[0]}, or add one there.`,
          node: node.source ?? node,
        });
      }
    };
    return { ImportDeclaration: visit, ImportExpression: visit };
  },
);
