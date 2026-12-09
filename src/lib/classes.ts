import {
  cookedOf,
  declarationsOf,
  type Fixer,
  innerRange,
  isClassAttribute,
  nameOf,
  type Node,
  programOf,
  valueNode,
  type Visitor,
} from "./ast.ts";

export interface ClassString {
  locked?: boolean;
  node: Node;
  text: string;
}

function lock(strings: ClassString[]): ClassString[] {
  return strings.map((string) => ({ ...string, locked: true }));
}

export const CLASS_FUNCTIONS = ["cn", "cva", "clsx", "twMerge"];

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
  for (const declaration of declarationsOf(program)) {
    for (const { id, init } of declaration?.declarations ?? []) {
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
  const program = programOf(node);
  const constants = programs.get(program) ?? moduleConstants(program);
  programs.set(program, constants);
  return constants;
}

export function classStrings(
  root: Node | null | undefined,
  constants = new Map<string, Node>(),
): ClassString[] {
  const open = new Set<Node>();
  const read = (
    node: Node | null | undefined,
    calls: boolean,
  ): ClassString[] => {
    const each = (child: Node | null | undefined) => read(child, calls);
    if (!node) {
      return [];
    }
    switch (node.type) {
      case "Literal": {
        return typeof node.value === "string"
          ? [{ node, text: node.value }]
          : [];
      }
      case "TemplateLiteral": {
        return [
          ...(node.quasis ?? []).flatMap((quasi) => {
            const cooked = cookedOf(quasi);
            return cooked ? [{ node: quasi, text: cooked }] : [];
          }),
          ...(node.expressions ?? []).flatMap(each),
        ];
      }
      case "JSXExpressionContainer":
      case "TSAsExpression":
      case "TSSatisfiesExpression": {
        return each(node.expression);
      }
      case "CallExpression": {
        return calls ? (node.arguments ?? []).flatMap(each) : [];
      }
      case "ConditionalExpression": {
        return [...each(node.consequent), ...each(node.alternate)];
      }
      case "LogicalExpression": {
        return [...each(node.left), ...each(node.right)];
      }
      case "ArrayExpression": {
        return (node.elements ?? []).flatMap(each);
      }
      case "ObjectExpression": {
        return (node.properties ?? []).flatMap((property) =>
          lock(each(property.key)).concat(each(valueNode(property))),
        );
      }
      case "MemberExpression": {
        return each(node.object);
      }
      case "Identifier": {
        const constant = constants.get(nameOf(node) ?? "");
        if (!constant || open.has(constant)) {
          return [];
        }
        open.add(constant);
        const strings = lock(read(constant, false));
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
      const edit = edits[token];
      if (edit === undefined) {
        return kept;
      }
      return edit && `${space}${edit}`;
    })
    .trimStart();

  return (fixer: Fixer) =>
    fixer.replaceTextRange([inner[0] + from, inner[0] + to], replaced);
}

export function classAttribute(opening: Node) {
  return (opening.attributes ?? []).find(isClassAttribute);
}

export interface Site {
  attribute: Node | undefined;
  tokens: string[];
}

export function classSites(
  functions: string[],
  inspect: (strings: ClassString[], site: Site) => void,
): Visitor {
  const classFunctions = new Set(functions);
  const inspected = new Set<Node>();
  const isClassCall = (node: Node | undefined) =>
    node?.type === "CallExpression" &&
    classFunctions.has(nameOf(node.callee) ?? "");
  const visit = (root: Node, attribute?: Node) => {
    const strings = classStrings(root, constantsOf(root));
    const fresh: ClassString[] = [];
    // A constant is written once, so it is reported at the first site that uses it and only read at the rest.
    for (const string of strings) {
      if (!inspected.has(string.node)) {
        inspected.add(string.node);
        fresh.push(string);
      }
    }
    inspect(fresh, {
      attribute,
      tokens: strings.flatMap(({ text }) => tokensOf(text)),
    });
  };
  return {
    CallExpression(node: Node) {
      if (!isClassCall(node)) {
        return;
      }
      let current = node.parent;
      while (current) {
        if (isClassAttribute(current) || isClassCall(current)) {
          return;
        }
        current = current.parent;
      }
      visit(node);
    },
    JSXAttribute(node: Node) {
      const value = valueNode(node);
      if (isClassAttribute(node) && value) {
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
