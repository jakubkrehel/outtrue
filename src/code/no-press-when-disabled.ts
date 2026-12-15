import { join } from "node:path";

import {
  elementOf,
  nameOf,
  type Node,
  rootOf,
  type Visitor,
} from "../lib/ast.ts";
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
  isOn,
  keyOf,
  hostTag,
} from "../lib/elements.ts";
import { isShadowed, propBinding } from "../lib/bindings.ts";
import { isFrom, sourceOf } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { sentence } from "../lib/messages.ts";
import { markupRule } from "../lib/template.ts";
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

const ELSEWHERE =
  /^(?:before|after|placeholder|file|marker|selection|first-line|first-letter|backdrop|details-content|\*{1,2}|\[&.*[_>+~].*)$/;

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
  return variantsOf(token).some(isActive) && SCALE.test(utilityOf(token));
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
    return !variants.some((variant) => ELSEWHERE.test(variant));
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
  const attribute = attributeOf(opening, "disabled");
  return attribute !== undefined && isOn(attribute);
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
  const element = elementOf(opening);
  const name = rootOf(element) ?? "";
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
    MARKED.has(parts.get(name) ?? "") &&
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
        const presses = tokens.filter(isPress);
        if (
          !presses.length ||
          tokens.some(isGuard) ||
          !unknown.every(callerClass)
        )
          return;
        const evidence = tokens.filter((token) =>
          variantsOf(token).some(
            (variant) => kindOf(variant) !== null && !ELSEWHERE.test(variant),
          ),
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
        const found = strings.flatMap((string) =>
          !string.conditional && !gated(string.node)
            ? tokensOf(string.text)
                .filter(
                  (token) =>
                    isPress(token) &&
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
        const others = [...new Set(presses)].filter(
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
        for (const { string, token } of found) {
          const written = guarded(token, guard);
          report({
            fix:
              others.length === 0 && presses.length === found.length
                ? tokenFix(string, { [token]: written })
                : undefined,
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
