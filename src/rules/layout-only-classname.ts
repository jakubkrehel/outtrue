import { join } from "node:path";

import {
  attributeName,
  elementName,
  elementOf,
  isClassAttribute,
  type Node,
  rootOf,
} from "../lib/ast.ts";
import {
  classStrings,
  classValue,
  isSlotAttribute,
  PLACEMENT_ROOTS,
  tokensOf,
  utilityOf,
} from "../lib/classes.ts";
import { readFresh } from "../lib/files.ts";
import { importedFrom, resolveImport } from "../lib/imports.ts";
import { boolean, folders, list, option } from "../lib/options.ts";
import { isUnder, primitiveFiles, PRIMITIVE_FILE } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

const LAYOUT_ROOTS = [
  ...PLACEMENT_ROOTS,
  "order",
  "self",
  "justify-self",
  "place-self",
  "col",
  "row",
  "z",
  "grow",
  "shrink",
  "float",
  "clear",
  "columns",
  "break-before",
  "break-after",
  "break-inside",
].join("|");

const ARRANGEMENT =
  "(?:inline-)?(?:flex|grid)|flex-(?:row|col)(?:-reverse)?|flex-(?:no)?wrap(?:-reverse)?|(?:gap|gap-x|gap-y|items|justify|justify-items|content|place-items|place-content|grid-cols|grid-rows|grid-flow|auto-cols|auto-rows|space-x|space-y|aspect|translate|translate-x|translate-y|scroll-m[xytrblse]?)-.+";

const BEHAVIOR =
  "(?:overflow|overscroll|select|pointer-events|touch|will-change|whitespace|wrap|snap|scroll-p[xytrblse]?|field-sizing|line-clamp)-.+|resize(?:-.+)?|scroll-(?:auto|smooth)|break-(?:words|all|keep|normal)|truncate|text-(?:ellipsis|clip|wrap|nowrap|balance|pretty)";

const LAYOUT = new RegExp(
  `^(?:(?:${LAYOUT_ROOTS})-.+|flex-(?:1|auto|none|initial)|grow|shrink|absolute|relative|fixed|sticky|static|hidden|block|inline-block|inline|contents|flow-root|visible|invisible|collapse|isolate|isolation-auto|(?:not-)?sr-only|not-prose|(?:group|peer)(?:/.+)?|@container(?:-normal)?(?:/.+)?|${ARRANGEMENT}|${BEHAVIOR})$`,
);

const ICON = /(?:^|\/)icons?(?:\/|$)/;

const STATE =
  /^(?:(?:in)?active|(?:un)?checked|(?:un)?selected|current|disabled|enabled|expanded|collapsed|highlighted|open(?:ed)?|closed|pressed|hover(?:ed)?|focus(?:ed)?|invalid|dragging)$/;

const LOOK = /\b(?:class|className|css|style|styled|styles|stylex|sx|tw)\b/;

const IMPORTS = /\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g;

function isStateSlot(attribute: Node) {
  return (attributeName(attribute) ?? "")
    .replace(/ClassName$/, "")
    .split(/(?=[A-Z])/)
    .some((word) => STATE.test(word.toLowerCase()));
}

export const layoutOnlyClassName = ratcheted(
  {
    allow: list([]),
    allowFor: option<Record<string, string[]>>({
      additionalProperties: { items: { type: "string" }, type: "array" },
      type: "object",
    })({}),
    primitives: folders("design-system/components"),
    slots: boolean(false),
  },
  ({
    file,
    options: { allow, allowFor, primitives, slots },
    project: { alias, root },
    report,
  }) => {
    const allowed = allow.map((pattern) => new RegExp(pattern));
    const allowedFor = new Map(
      Object.entries(allowFor).map(([name, patterns]) => [
        name,
        patterns.map((pattern) => new RegExp(pattern)),
      ]),
    );
    const { collect, sources } = importedFrom(primitives, file, alias);
    const looks = new Map<string, boolean>();
    const hasLook = (source: string) => {
      const target = resolveImport(file, source, alias);
      const path = primitiveFiles(root, primitives).find(
        (candidate) =>
          candidate === target ||
          [target, `${target}/index`].includes(
            candidate.replace(PRIMITIVE_FILE, ""),
          ),
      );
      const text = path === undefined ? null : readFresh(join(root, path));
      return (
        text === null ||
        LOOK.test(text) ||
        [...text.matchAll(IMPORTS)].some(
          ([, imported = ""]) =>
            imported.startsWith(".") ||
            isUnder(
              resolveImport(path ?? file, imported, alias) ?? imported,
              primitives,
            ),
        )
      );
    };
    const isStyled = (source: string) => {
      const known = looks.get(source) ?? hasLook(source);
      looks.set(source, known);
      return known;
    };
    return {
      ImportDeclaration: collect,
      JSXOpeningElement(node: Node) {
        const element = elementOf(node);
        const name = elementName(element);
        const source = sources.get(rootOf(element) ?? "");
        const attributes = [
          ...(node.attributes ?? []).filter(isClassAttribute),
          ...(slots
            ? (node.attributes ?? []).filter(
                (attribute) =>
                  isSlotAttribute(attribute) && !isStateSlot(attribute),
              )
            : []),
        ];
        if (
          !source ||
          attributes.length === 0 ||
          ICON.test(source) ||
          name.endsWith("Icon") ||
          !isStyled(source)
        ) {
          return;
        }
        const permitted = [...allowed, ...(allowedFor.get(name) ?? [])];
        for (const attribute of attributes) {
          const restyles = classStrings(classValue(attribute))
            .flatMap(({ text }) => tokensOf(text))
            .filter((token) => {
              const utility = utilityOf(token);
              return !(
                LAYOUT.test(utility) ||
                permitted.some(
                  (pattern) => pattern.test(utility) || pattern.test(token),
                )
              );
            });
          if (restyles.length === 0) {
            continue;
          }
          const listed = restyles.slice(0, 3).join(", ");
          const rest =
            restyles.length > 3 ? ` and ${restyles.length - 3} more` : "";
          const verb = restyles.length === 1 ? "restyles" : "restyle";
          report({
            message: `${attributeName(attribute)} on <${name}> can only place it or arrange its children: margin, size, position and flex or grid layout. ${listed}${rest} ${verb} the component. Use a prop, or add a variant in ${source}.`,
            node: attribute,
          });
        }
      },
    };
  },
  "elements",
);
