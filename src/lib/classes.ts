import {
  attributeName,
  FUNCTIONS,
  isClassAttribute,
  innerRange,
  type Fixer,
  type Node,
  type Visitor,
} from "./ast.ts";
import { analyzeClasses, type ClassString } from "./class-analysis.ts";
import { helperOf } from "./class-bindings.ts";
import { classAttributes, isSlotAttribute } from "./class-inputs.ts";
import { SINCE_4_2 } from "./palette.ts";
import { type Version } from "./tailwind.ts";

export { classStrings, type ClassString } from "./class-analysis.ts";
export { CLASS_FUNCTIONS, constantsOf } from "./class-bindings.ts";
export { classAttribute, isSlotAttribute } from "./class-inputs.ts";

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

export const IMPORTANT = /^(!?)(.*?)(!?)$/;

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

export interface Site {
  attribute: Node | undefined;
  attributes: Node[];
  tokens: string[];
  unknown: Node[];
}

export function classSites(
  functions: string[] | undefined,
  inspect: (strings: ClassString[], site: Site) => void,
): Visitor {
  const consumed = new WeakSet<Node>();
  const visit = (roots: Node[], attributes: Node[]) => {
    const { strings, unknown } = analyzeClasses(roots, functions, consumed);
    const attribute = attributes[0];
    inspect(strings, {
      attribute,
      attributes,
      unknown,
      tokens: strings.flatMap(({ text }) => tokensOf(text)),
    });
  };
  return {
    CallExpression(node: Node) {
      if (consumed.has(node) || !helperOf(node, functions)) return;
      for (let parent = node.parent; parent; parent = parent.parent) {
        // A callback starts a separate class expression the outer walk cannot read.
        if (FUNCTIONS.has(parent.type)) break;
        if (consumed.has(parent)) return;
      }
      visit([node], []);
    },
    JSXAttribute(node: Node) {
      if (!node.parent) return;
      if (isSlotAttribute(node)) return visit([node], [node]);
      if (!isClassAttribute(node) && attributeName(node) !== "classList")
        return;
      const attributes = classAttributes(node.parent);
      if (attributes[0] === node) visit(attributes, attributes);
    },
  };
}

export const COLOR_ROOTS = [
  "text",
  "bg",
  "border",
  "border-[xytrblse]",
  "border-b[se]",
  "text-shadow",
  "drop-shadow",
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
]
  .toSorted((a, b) => b.length - a.length)
  .join("|");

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

export function paletteScales(version: Version) {
  const [major = 0, minor = 0] = version ?? [];
  return major > 4 || (major === 4 && minor >= 2)
    ? [...PALETTE, ...SINCE_4_2]
    : PALETTE;
}
