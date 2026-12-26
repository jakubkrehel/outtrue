import { join } from "node:path";

import { nameOf, type Node, type Visitor } from "../lib/ast.ts";
import {
  classSites,
  constantsOf,
  tokenFix,
  tokensOf,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  describe,
  hasSpread,
  importedTag,
  isOn,
  keyOf,
  hostTag,
} from "../lib/elements.ts";
import { isShadowed, propBinding } from "../lib/bindings.ts";
import { isFrom, sourceOf } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { sentence } from "../lib/messages.ts";
import { markupRule } from "../lib/template.ts";
import { boxOf } from "../lib/transition-classes.ts";
import { tailwindMajor } from "../lib/tailwind.ts";

const LIBRARIES = [
  "@base-ui/react",
  "@base-ui-components/react",
  "radix-ui",
  "@radix-ui/",
];

const SUBPATH =
  /^(?:@radix-ui\/react-|@base-ui(?:-components)?\/react\/)([\w-]+)/;

// Only these components mark a disabled part with data-disabled: Radix's dialog, popover, tooltip and toast buttons pass disabled through without it, and Base UI's Tooltip.Trigger never disables its element.
const MARKED = new Set([
  "autocomplete",
  "button",
  "checkbox",
  "combobox",
  "dropdownmenu",
  "menu",
  "menubar",
  "navigationmenu",
  "radio",
  "radiogroup",
  "select",
  "slider",
  "switch",
  "tabs",
  "toggle",
  "togglegroup",
]);

const SCALE = /^scale-(?:\d+(?:\.\d+)?|\[[^\]]+\])$/;

const RESTING = new Set(["scale-100", "scale-[1]", "scale-[100%]"]);

const STATE = /disabled|enabled/i;

type Kind = "data" | "native";

const GUARDS: Record<Kind, [string, string]> = {
  data: ["not-data-disabled", "[&:not([data-disabled])]"],
  native: ["not-disabled", "[&:not(:disabled)]"],
};

const REASONS: Record<Kind, string> = {
  data: ":active ignores data-disabled",
  native: ":active matches a disabled button",
};

interface Target {
  host: boolean;
  kind: Kind;
  subject: string;
}

function isActive(variant: string) {
  return variant === "active" || variant === "[&:active]";
}

function isPress(token: string) {
  return SCALE.test(utilityOf(token)) && variantsOf(token).some(isActive);
}

function kindOf(variant: string): Kind | null {
  if (variant === "disabled" || variant === "[&:disabled]") {
    return "native";
  }
  return /^data-(?:disabled$|\[disabled[\]=])|^\[&\[data-disabled/.test(variant)
    ? "data"
    : null;
}

function isGuard(token: string) {
  const variants = variantsOf(token);
  const utility = utilityOf(token);
  if (utility === "pointer-events-none") {
    return true;
  }
  return (
    (utility.startsWith("scale-") || utility === "transform-none") &&
    variants.some(
      (variant) => /disabled/.test(variant) && !/^not-|:not\(/.test(variant),
    )
  );
}

// A disabled variant or compound variant can gate an otherwise static press.
function gated(node: Node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (
      parent.type === "ObjectExpression" &&
      parent.properties?.some((property) => STATE.test(keyOf(property) ?? ""))
    )
      return true;
  }
  return false;
}

function callerClass(node: Node) {
  if (propBinding(node) === "prop") return true;
  let root: Node | undefined = node;
  while (root?.type === "MemberExpression") root = root.object;
  return (
    node.type === "MemberExpression" &&
    root?.type === "Identifier" &&
    !isShadowed(root) &&
    constantsOf(root).has(nameOf(root) ?? "")
  );
}

function guarded(token: string, guard: string) {
  const variants = variantsOf(token);
  const before = variants
    .slice(0, variants.findIndex(isActive))
    .map((variant) => `${variant}:`)
    .join("");
  return `${before}${guard}:${token.slice(before.length)}`;
}

function isDisabled(opening: Node) {
  return isOn(attributeOf(opening, "disabled"));
}

function componentOf(source: string, specifier: Node) {
  const [, path] = SUBPATH.exec(source) ?? [];
  const name =
    path ??
    (specifier.type === "ImportSpecifier" ? nameOf(specifier.imported) : null);
  return name?.replaceAll("-", "").toLowerCase() ?? "";
}

function targetOf(
  opening: Node,
  kinds: Kind[],
  parts: Map<string, string>,
): Target | null {
  const tag = hostTag(opening);
  const [mirrored] = hasSpread(opening) ? kinds : [];
  if (tag === "button" || tag === "input") {
    const subject = `this ${describe(opening)}`;
    if (isDisabled(opening)) {
      return { host: true, kind: "native", subject };
    }
    return mirrored ? { host: true, kind: mirrored, subject } : null;
  }
  return tag === null &&
    MARKED.has(parts.get(importedTag(opening) ?? "") ?? "") &&
    (isDisabled(opening) || mirrored)
    ? { host: false, kind: "data", subject: describe(opening) }
    : null;
}

export const noPressWhenDisabled = markupRule(
  { functions: list() },
  ({ file, options: { functions }, project: { root }, report }): Visitor => {
    const parts = new Map<string, string>();
    let major: [number | undefined] | undefined;
    const sites = classSites(
      functions,
      (strings, { attribute, tokens, unknown }) => {
        const hostTokens = tokens.filter((token) => !boxOf(token));
        const presses = hostTokens.filter(isPress);
        if (
          !presses.length ||
          hostTokens.some(isGuard) ||
          !unknown.every(callerClass)
        )
          return;
        const evidence = hostTokens.filter((token) =>
          variantsOf(token).some((variant) => kindOf(variant) !== null),
        );
        const kinds = evidence.flatMap((token) =>
          variantsOf(token).flatMap((variant) => kindOf(variant) ?? []),
        );
        const opening = attribute?.parent;
        const [kind] = kinds;
        const target = opening
          ? targetOf(opening, kinds, parts)
          : kind && { host: false, kind, subject: "this element" };
        if (!target) {
          return;
        }
        const pressTokens = new Set(presses);
        const found = strings.flatMap((string) =>
          !string.conditional && !gated(string.node)
            ? tokensOf(string.text)
                .filter(
                  (token) =>
                    pressTokens.has(token) &&
                    !RESTING.has(utilityOf(token)) &&
                    !variantsOf(token).some((variant) => STATE.test(variant)),
                )
                .map((token) => ({ string, token }))
            : [],
        );
        if (found.length === 0) {
          return;
        }
        major ??= [tailwindMajor(join(root, file))];
        const modern = (major[0] ?? 0) >= 4;
        const [current, older] = GUARDS[target.kind];
        const guard = modern
          ? current
          : target.kind === "native" && target.host
            ? "enabled"
            : older;
        const reported = new Set(found.map(({ token }) => token));
        const others = [...pressTokens].filter(
          (token) =>
            !reported.has(token) &&
            !variantsOf(token).some((variant) => STATE.test(variant)),
        );
        const shown = opening
          ? ""
          : `, and ${evidence[0]} shows it can be disabled`;
        const kept =
          others.length > 0
            ? `, and turn ${sentence(others)} into ${sentence(others.map((token) => guarded(token, guard)))} so ${others.length > 1 ? "they still win" : "it still wins"}`
            : "";
        const edits = found.map(({ string, token }) => {
          const written = guarded(token, guard);
          return {
            string,
            token,
            written,
            fix: tokenFix(string, { [token]: written }),
          };
        });
        const canFix =
          presses.length === found.length &&
          edits.every(({ fix }) => fix !== undefined);
        for (const { string, token, written, fix } of edits) {
          report({
            fix: canFix ? fix : undefined,
            message: `${token} still scales ${target.subject} while it is disabled, because ${REASONS[target.kind]}${shown}. Write ${written}${kept}.`,
            node: string.node,
          });
        }
      },
    );
    return {
      ...sites,
      Program(program: Node) {
        for (const statement of program.body ?? []) {
          const source = sourceOf(statement) ?? "";
          if (
            statement.type === "ImportDeclaration" &&
            isFrom(source, LIBRARIES)
          ) {
            for (const specifier of statement.specifiers ?? []) {
              const local = nameOf(specifier.local);
              if (local) {
                parts.set(local, componentOf(source, specifier));
              }
            }
          }
        }
      },
    };
  },
);
