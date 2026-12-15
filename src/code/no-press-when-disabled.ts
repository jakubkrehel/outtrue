import { join } from "node:path";

import {
  cookedOf,
  elementOf,
  nameOf,
  type Node,
  rootOf,
  stringOf,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  type ClassString,
  classSites,
  constantsOf,
  tokenFix,
  tokensOf,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  certainClasses,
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
import { ratcheted } from "../lib/ratchet.ts";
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

const VALUES = new Set([
  "ArrayExpression",
  "Literal",
  "ObjectExpression",
  "TemplateLiteral",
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

interface Piece {
  conditional: boolean;
  string: ClassString;
}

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

function piecesOf(root: Node, functions: Set<string>): Piece[] {
  const constants = constantsOf(root);
  const open = new Set<Node>();
  const read = (
    node: Node | null | undefined,
    conditional: boolean,
    locked: boolean,
  ): Piece[] => {
    const each = (child: Node | null | undefined, held = conditional) =>
      read(child, held, locked);
    switch (node?.type) {
      case "VLiteral":
      case "SvelteLiteral":
      case "Literal": {
        const text = stringOf(node);
        return text === null
          ? []
          : [{ conditional, string: { locked, node, text } }];
      }
      case "TemplateLiteral": {
        return [
          ...(node.quasis ?? []).flatMap((quasi) => {
            const text = cookedOf(quasi);
            return text
              ? [{ conditional, string: { locked: true, node: quasi, text } }]
              : [];
          }),
          ...(node.expressions ?? []).flatMap((expression) => each(expression)),
        ];
      }
      case "VExpressionContainer":
      case "SvelteMustacheTag":
      case "JSXExpressionContainer":
      case "TSAsExpression":
      case "TSSatisfiesExpression": {
        return each(node.expression);
      }
      case "CallExpression": {
        return functions.has(nameOf(node.callee) ?? "")
          ? (node.arguments ?? []).flatMap((argument) => each(argument))
          : [];
      }
      case "ConditionalExpression": {
        return [...each(node.consequent, true), ...each(node.alternate, true)];
      }
      case "LogicalExpression": {
        return [...each(node.left, true), ...each(node.right, true)];
      }
      case "ArrayExpression": {
        return (node.elements ?? []).flatMap((element) => each(element));
      }
      case "ObjectExpression": {
        const properties = node.properties ?? [];
        const gated =
          conditional ||
          properties.some((property) => STATE.test(keyOf(property) ?? ""));
        return properties.flatMap((property) =>
          (property.computed || property.key?.type === "Literal"
            ? read(property.key, true, true)
            : []
          ).concat(read(valueNode(property), gated, locked)),
        );
      }
      case "MemberExpression": {
        return read(node.object, true, true);
      }
      case "Identifier": {
        const constant = constants.get(nameOf(node) ?? "");
        if (!constant || open.has(constant) || isShadowed(node)) {
          return [];
        }
        open.add(constant);
        const pieces = read(constant, conditional, true);
        open.delete(constant);
        return pieces;
      }
      default: {
        return [];
      }
    }
  };
  return read(root, false, false);
}

function rootIdentifier(node: Node | undefined): Node | undefined {
  return node?.type === "MemberExpression" ? rootIdentifier(node.object) : node;
}

function holdsClasses(value: Node | undefined, functions: Set<string>) {
  return (
    VALUES.has(value?.type ?? "") ||
    (value?.type === "CallExpression" &&
      functions.has(nameOf(value.callee) ?? ""))
  );
}

function isSeen(
  node: Node | null | undefined,
  functions: Set<string>,
  constants: Map<string, Node>,
  open = new Set<Node>(),
): boolean {
  const seen = (child: Node | null | undefined) =>
    isSeen(child, functions, constants, open);
  if (!node) {
    return true;
  }
  switch (node.type) {
    case "VExpressionContainer":
    case "SvelteMustacheTag":
    case "JSXExpressionContainer":
    case "TSAsExpression":
    case "TSNonNullExpression":
    case "TSSatisfiesExpression": {
      return seen(node.expression);
    }
    case "VLiteral":
    case "SvelteLiteral":
    case "Literal": {
      return true;
    }
    case "TemplateLiteral": {
      return (node.expressions ?? []).every(seen);
    }
    case "CallExpression": {
      return (
        functions.has(nameOf(node.callee) ?? "") &&
        (node.arguments ?? []).every(seen)
      );
    }
    case "ConditionalExpression": {
      return seen(node.consequent) && seen(node.alternate);
    }
    case "LogicalExpression": {
      return (node.operator === "&&" || seen(node.left)) && seen(node.right);
    }
    case "ArrayExpression": {
      return (node.elements ?? []).every(seen);
    }
    case "ObjectExpression": {
      return (node.properties ?? []).every((property) => {
        const value = valueNode(property);
        return (
          property.type === "Property" &&
          (!property.computed || seen(property.key)) &&
          (!holdsClasses(value, functions) || seen(value))
        );
      });
    }
    case "Identifier":
    case "MemberExpression": {
      if (nameOf(node) === "undefined" || propBinding(node) === "prop") {
        return true;
      }
      const root = rootIdentifier(node);
      const constant = constants.get(nameOf(root) ?? "");
      if (!root || !constant || isShadowed(root) || open.has(constant)) {
        return false;
      }
      open.add(constant);
      const whole = seen(constant);
      open.delete(constant);
      return whole;
    }
    default: {
      return false;
    }
  }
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

export const noPressWhenDisabled = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ file, options: { functions }, project: { root }, report }): Visitor => {
    const classFunctions = new Set(functions);
    const parts = new Map<string, string>();
    let call: Node | undefined;
    let major: [number | undefined] | undefined;
    const sites = classSites(functions, (strings, { attribute, tokens }) => {
      const presses = tokens.filter(isPress);
      const site = attribute ? valueNode(attribute) : call;
      if (
        attribute &&
        attribute.type !== "JSXAttribute" &&
        (!attribute.parent || !certainClasses(attribute.parent, functions))
      )
        return;
      if (
        presses.length === 0 ||
        !site ||
        tokens.some(isGuard) ||
        !isSeen(site, classFunctions, constantsOf(site))
      ) {
        return;
      }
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
      const fresh = new Map(strings.map((string) => [string.node, string]));
      const found = piecesOf(site, classFunctions).flatMap(
        ({ conditional, string }) =>
          !conditional && fresh.has(string.node)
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
            !fresh.get(string.node)?.locked &&
            others.length === 0 &&
            presses.length === found.length
              ? tokenFix(string, { [token]: written })
              : undefined,
          message: `${token} still scales ${target.subject} while it is disabled, because ${REASONS[target.kind]}${shown}. Write ${written}${kept}.`,
          node: string.node,
        });
      }
    });
    return {
      ...sites,
      CallExpression(node: Node) {
        call = node;
        sites["CallExpression"]?.(node);
      },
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
  "classes",
);
