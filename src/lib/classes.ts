import {
  attributeName,
  cookedOf,
  declarationsOf,
  directiveOf,
  elementOf,
  type Fixer,
  FUNCTIONS,
  innerRange,
  isClassAttribute,
  nameOf,
  type Node,
  programOf,
  stringOf,
  unwrapped,
  valueNode,
  type Visitor,
} from "./ast.ts";
import { isShadowed } from "./bindings.ts";
import {
  inTemplateFile,
  matchesBinding,
  quotedVerbatim,
  scriptOf,
} from "./template.ts";

export interface ClassString {
  locked?: boolean;
  node: Node;
  text: string;
}

function lock(strings: ClassString[]): ClassString[] {
  return strings.map((string) => ({ ...string, locked: true }));
}

export const CLASS_FUNCTIONS = ["cn", "cva", "clsx", "tv", "twMerge"];

export const PLACEMENT_ROOTS = [
  "w",
  "h",
  "size",
  "min-w",
  "max-w",
  "min-h",
  "max-h",
  "basis",
  "m",
  "mx",
  "my",
  "mt",
  "mr",
  "mb",
  "ml",
  "ms",
  "me",
  "inset",
  "inset-x",
  "inset-y",
  "top",
  "right",
  "bottom",
  "left",
  "start",
  "end",
];

const CONSTANT_TYPES = new Set([
  "ArrayExpression",
  "Literal",
  "ObjectExpression",
  "TemplateLiteral",
  "TSAsExpression",
  "TSSatisfiesExpression",
]);

function moduleConstants(program: Node) {
  const constants = new Map<string, Node>();
  const declarations = declarationsOf(program).flatMap((node) =>
    node?.type === "SvelteScriptElement" ? declarationsOf(node) : [node],
  );
  for (const declaration of declarations) {
    if (declaration?.kind !== "const") {
      continue;
    }
    for (const { id, init } of declaration.declarations ?? []) {
      const name = nameOf(id);
      if (name && init && CONSTANT_TYPES.has(init.type)) {
        constants.set(name, init);
      }
    }
  }
  return constants;
}

const programs = new WeakMap<Node, Map<string, Node>>();

export function constantsOf(node: Node) {
  const program = scriptOf(programOf(node));
  const constants = programs.get(program) ?? moduleConstants(program);
  programs.set(program, constants);
  return constants;
}

type Reading = "classes" | "config" | "props" | "variants";

const CLASS_KEYS = new Set(["class", "className"]);

const VARIANT_KEYS = new Map<string, Reading>([
  ["base", "classes"],
  ["slots", "variants"],
  ["compoundSlots", "props"],
  ["compoundVariants", "props"],
  ["variants", "variants"],
]);

function keyName({ computed, key }: Node) {
  if (typeof key?.value === "string") {
    return key.value;
  }
  return computed ? "" : (nameOf(key) ?? "");
}

function selectedMember(held: Node, member: Node) {
  const { computed, property } = member;
  if (held.type === "ArrayExpression") {
    const index = property?.value;
    if (
      typeof index !== "number" ||
      held.elements?.some((item) => item?.type === "SpreadElement")
    )
      return undefined;
    return held.elements?.[index];
  }
  if (held.type !== "ObjectExpression") return undefined;
  const properties = held.properties ?? [];
  if (properties.some((item) => !keyName(item))) return undefined;
  const name = computed ? stringOf(property) : nameOf(property);
  const selected =
    name === null && property?.type === "Identifier" && properties.length === 1
      ? properties[0]
      : properties.findLast((item) => keyName(item) === name);
  return valueNode(selected);
}

export function isApart(quasis: string[], index: number) {
  const before = quasis[index] ?? "";
  const after = quasis[index + 1] ?? "";
  return (
    (before === "" ? index === 0 : /\s$/.test(before)) &&
    (after === "" ? index === quasis.length - 2 : /^\s/.test(after))
  );
}

function svelteClasses(
  node: Node,
  each: (part: Node | undefined) => ClassString[],
): ClassString[] {
  const parts = Array.isArray(node.value) ? node.value : [];
  if (parts.length === 1) {
    const strings = each(parts[0]);
    // A directive can remove the replacement class after the attribute applies it.
    return node.parent?.attributes?.some(
      (attr) => attr.type === "SvelteDirective" && attr.kind === "Class",
    )
      ? lock(strings)
      : strings;
  }
  // A class can straddle two parts, as in mt-{size}. Only read whole tokens.
  return lock(
    parts.flatMap((part, index) => {
      const left = parts[index - 1];
      const right = parts[index + 1];
      if (part.type === "SvelteLiteral") {
        let text = stringOf(part) ?? "";
        if (left) text = text.replace(/^\S+/, "");
        if (right) text = text.replace(/\S+$/, "");
        return text ? [{ node: part, text }] : [];
      }
      if (
        (left && !/\s$/.test(stringOf(left) ?? "")) ||
        (right && !/^\s/.test(stringOf(right) ?? ""))
      )
        return [];
      return each(part);
    }),
  );
}

export function classStrings(
  root: Node | null | undefined,
  constants = new Map<string, Node>(),
  functions = CLASS_FUNCTIONS,
): ClassString[] {
  const classFunctions = new Set(functions);
  const open = new Set<Node>();
  const read = (
    node: Node | null | undefined,
    calls: boolean,
    reading: Reading = "classes",
  ): ClassString[] => {
    const each = (child: Node | null | undefined) =>
      read(child, calls, reading);
    if (!node) {
      return [];
    }
    switch (node.type) {
      case "SvelteDirective": {
        const key = directiveOf(node);
        const text = nameOf(key);
        return node.kind === "Class" &&
          key &&
          text &&
          !(node.expression?.type === "Literal" && !node.expression.value)
          ? [{ node: key, text, locked: true }]
          : [];
      }
      case "SvelteAttribute": {
        return svelteClasses(node, each);
      }
      case "SvelteLiteral":
      case "VLiteral":
      case "Literal": {
        const text = stringOf(node);
        if (text === null) return [];
        return node.type === "VLiteral" && !quotedVerbatim(node, text)
          ? [{ node, text, locked: true }]
          : [{ node, text }];
      }
      case "TemplateLiteral": {
        const quasis = (node.quasis ?? []).map(
          (quasi) => cookedOf(quasi) ?? "",
        );
        return [
          ...(node.quasis ?? []).flatMap((quasi, index) => {
            let text = quasis[index] ?? "";
            if (index > 0) text = text.replace(/^\S+/, "");
            if (index < quasis.length - 1) text = text.replace(/\S+$/, "");
            return text ? [{ node: quasi, text }] : [];
          }),
          ...(node.expressions ?? []).flatMap((expression, index) =>
            isApart(quasis, index) ? each(expression) : [],
          ),
        ];
      }
      case "SvelteMustacheTag":
      case "VExpressionContainer":
      case "JSXExpressionContainer":
      case "TSAsExpression":
      case "TSSatisfiesExpression": {
        return each(node.expression);
      }
      case "CallExpression": {
        if (!calls) {
          return [];
        }
        const name = nameOf(node.callee) ?? "";
        const known = classFunctions.has(name);
        if (!known && inTemplateFile(node)) return [];
        if (known && name === "tv") {
          const config = unwrapped(node.arguments?.[0]);
          const held =
            config?.type === "Identifier"
              ? unwrapped(constants.get(nameOf(config) ?? ""))
              : config;
          if (held?.type === "ObjectExpression")
            return read(config, calls, "config");
          // An explicit functions list can also name a string helper called tv.
          if (functions === CLASS_FUNCTIONS) return [];
        }
        return (node.arguments ?? []).flatMap((argument, index) => {
          if (!known) return read(argument, calls, "props");
          const config =
            name === "tv" ||
            (name === "cva" && (index === 1 || node.arguments?.length === 1));
          return read(argument, calls, config ? "config" : "classes");
        });
      }
      case "ConditionalExpression": {
        return [...each(node.consequent), ...each(node.alternate)];
      }
      case "LogicalExpression": {
        if (node.operator === "&&") {
          return node.left?.type === "Literal" && !node.left.value
            ? []
            : each(node.right);
        }
        return [...each(node.left), ...each(node.right)];
      }
      case "ArrayExpression": {
        return (node.elements ?? []).flatMap(each);
      }
      case "ObjectExpression": {
        return (node.properties ?? []).flatMap((property) => {
          const name = keyName(property);
          const value = valueNode(property);
          const key = () =>
            property.computed || property.key?.type === "Literal"
              ? lock(read(property.key, calls))
              : [];
          if (reading === "variants") {
            return each(value);
          }
          if (value?.type === "Literal" && !value.value) return [];
          if (reading === "props") {
            // A call it does not know may be clsx under another name, such as cx, whose keys are classes.
            return CLASS_KEYS.has(name) ? read(value, calls) : key();
          }
          if (reading === "config") {
            const field = VARIANT_KEYS.get(name);
            return field ? read(value, calls, field) : [];
          }
          return key();
        });
      }
      case "MemberExpression": {
        const object = node.object;
        if (object?.type !== "Identifier" || isShadowed(object)) return [];
        const init = constants.get(nameOf(object) ?? "");
        if (!init || !matchesBinding(object, init)) return [];
        const held = unwrapped(init);
        if (!held || open.has(held)) return [];
        const selected = selectedMember(held, node);
        open.add(held);
        const strings = lock(read(selected, false, reading));
        open.delete(held);
        return strings;
      }
      case "Identifier": {
        const constant = constants.get(nameOf(node) ?? "");
        if (
          !constant ||
          open.has(constant) ||
          isShadowed(node) ||
          !matchesBinding(node, constant)
        ) {
          return [];
        }
        open.add(constant);
        const strings = lock(read(constant, false, reading));
        open.delete(constant);
        return strings;
      }
      default: {
        return [];
      }
    }
  };
  return read(root, true);
}

export function variantsOf(token: string) {
  const variants: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < token.length; index++) {
    const character = token[index];
    if (character === "[" || character === "(") {
      depth++;
    } else if (character === "]" || character === ")") {
      depth--;
    } else if (character === ":" && depth === 0) {
      variants.push(token.slice(start, index));
      start = index + 1;
    }
  }
  return variants;
}

function variantEnd(token: string) {
  return variantsOf(token).reduce(
    (end, variant) => end + variant.length + 1,
    0,
  );
}

export function variantOf(token: string) {
  return token.slice(0, variantEnd(token));
}

export function utilityOf(token: string) {
  return token
    .slice(variantEnd(token))
    .replace(/^!/, "")
    .replace(/!$/, "")
    .replace(/^-/, "");
}

export function tokensOf(text: string) {
  return text.split(/\s+/).filter(Boolean);
}

export function tokenFix(
  { locked, node, text }: ClassString,
  edits: Record<string, string>,
) {
  const inner = locked ? undefined : innerRange(node, text);
  const found = [...text.matchAll(/\S+/g)].filter(([token]) =>
    Object.hasOwn(edits, token),
  );
  const [first] = found;
  const last = found.at(-1);

  if (
    !(inner && first && last) ||
    found.length !== Object.keys(edits).length ||
    new Set(found.map(([token]) => token)).size !== found.length
  ) {
    return undefined;
  }

  const from = first.index;
  const to = last.index + last[0].length;
  const replaced = text
    .slice(from, to)
    .replaceAll(/(\s*)(\S+)/g, (kept: string, space: string, token: string) => {
      const edit = Object.hasOwn(edits, token) ? edits[token] : undefined;
      if (edit === undefined) {
        return kept;
      }
      return edit && `${space}${edit}`;
    })
    .trimStart();

  return (fixer: Fixer) =>
    fixer.replaceTextRange([inner[0] + from, inner[0] + to], replaced);
}

export function classValue(attribute: Node | undefined) {
  return attribute?.type === "SvelteAttribute" ||
    attribute?.type === "SvelteDirective"
    ? attribute
    : valueNode(attribute);
}

export function classAttribute(opening: Node) {
  return (opening.attributes ?? []).find(isClassAttribute);
}

const SLOT = /^[a-z][A-Za-z0-9]*ClassName$/;

export function isSlotAttribute(node: Node | undefined) {
  return node?.type === "JSXAttribute" && SLOT.test(attributeName(node) ?? "");
}

export interface Site {
  root: Node;
  attribute: Node | undefined;
  tokens: string[];
}

export function classSites(
  functions: string[],
  inspect: (strings: ClassString[], site: Site) => void,
): Visitor {
  const classFunctions = new Set(functions);
  const inspected = new WeakSet<Node>();
  const isClassCall = (node: Node | undefined) =>
    node?.type === "CallExpression" &&
    classFunctions.has(nameOf(node.callee) ?? "");
  const visit = (root: Node, attribute?: Node) => {
    const strings = classStrings(root, constantsOf(root), functions);
    const toggled = attribute?.parent?.attributes?.some(
      (attr) => attributeName(attr) === "classList",
    );
    inspect(toggled ? lock(strings) : strings, {
      attribute,
      root,
      tokens: strings.flatMap(({ text }) => tokensOf(text)),
    });
  };
  return {
    CallExpression(node: Node) {
      if (!isClassCall(node)) {
        return;
      }
      let enclosed = false;
      for (let current = node.parent; current; current = current.parent) {
        // The attribute reader stops at callbacks, so visit calls inside them separately.
        enclosed ||= FUNCTIONS.has(current.type);
        if (isClassCall(current) || (!enclosed && inspected.has(current))) {
          return;
        }
      }
      visit(node);
    },
    JSXAttribute(node: Node) {
      const value = classValue(node);
      if (!value) return;
      const solid =
        attributeName(node) === "classList" &&
        node.parent &&
        /^[a-z]/.test(nameOf(elementOf(node.parent)) ?? "") &&
        value.expression?.type === "ObjectExpression";
      if (solid || isClassAttribute(node) || isSlotAttribute(node)) {
        inspected.add(node);
        visit(value, node);
      }
    },
  };
}

export const COLOR_ROOTS = [
  "text",
  "bg",
  "border",
  "border-[xytrblse]",
  "ring",
  "ring-offset",
  "inset-ring",
  "outline",
  "fill",
  "stroke",
  "divide",
  "decoration",
  "shadow",
  "inset-shadow",
  "from",
  "via",
  "to",
  "placeholder",
  "caret",
  "accent",
].join("|");

export const PALETTE = [
  "slate",
  "gray",
  "zinc",
  "neutral",
  "stone",
  "red",
  "orange",
  "amber",
  "yellow",
  "lime",
  "green",
  "emerald",
  "teal",
  "cyan",
  "sky",
  "blue",
  "indigo",
  "violet",
  "purple",
  "fuchsia",
  "pink",
  "rose",
];
