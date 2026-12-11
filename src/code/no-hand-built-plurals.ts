import {
  attributeName,
  cookedOf,
  nameOf,
  type Node,
  stringOf,
  type Visitor,
} from "../lib/ast.ts";
import { calleeName, COPY_ATTRIBUTES, TOAST_CALLS } from "../lib/copy.ts";
import { ratcheted } from "../lib/ratchet.ts";

const IRREGULAR: Record<string, string> = {
  child: "children",
  "doesn't": "don't",
  does: "do",
  foot: "feet",
  "hasn't": "haven't",
  has: "have",
  "isn't": "aren't",
  is: "are",
  it: "they",
  its: "their",
  man: "men",
  person: "people",
  that: "those",
  this: "these",
  "wasn't": "weren't",
  was: "were",
  woman: "women",
};

const FLIPPED: Record<string, string> = {
  "<": ">",
  "<=": ">=",
  ">": "<",
  ">=": "<=",
};

const SINGULAR_FIRST = new Set(["==", "===", "<=1", "<2"]);

const PLURAL_FIRST = new Set(["!=", "!==", ">1", ">=2"]);

const PASSED = new Set([
  "LogicalExpression",
  "TemplateLiteral",
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
]);

function literalOf(node: Node | undefined) {
  if (node?.type === "Literal") {
    return stringOf(node);
  }
  return node?.type === "TemplateLiteral" && node.expressions?.length === 0
    ? (cookedOf(node.quasis?.[0] ?? { type: "" }) ?? null)
    : null;
}

function inflects(one: string, other: string) {
  return (
    other === `${one}s` ||
    other === `${one}es` ||
    (one.endsWith("y") && other === `${one.slice(0, -1)}ies`) ||
    (Object.hasOwn(IRREGULAR, one) && IRREGULAR[one] === other)
  );
}

function isPair(singular: string, plural: string) {
  const one = singular.trim().toLowerCase().replaceAll("’", "'");
  const other = plural.trim().toLowerCase().replaceAll("’", "'");
  if (one === "") {
    return other === "s" || other === "es";
  }
  const ones = one.split(/\s+/);
  const others = other.split(/\s+/);
  return (
    ones.length === others.length &&
    ones.every((word) => /^\p{L}[\p{L}']+$/u.test(word)) &&
    ones.some((word, index) => word !== others[index]) &&
    ones.every(
      (word, index) =>
        word === others[index] || inflects(word, others[index] ?? ""),
    )
  );
}

function comparisonOf(test: Node | undefined) {
  if (test?.type !== "BinaryExpression") {
    return null;
  }
  const { left, right } = test;
  const flipped = left?.type === "Literal" && typeof left.value === "number";
  const number = flipped ? left : right;
  const counted = flipped ? right : left;
  if (number?.type !== "Literal" || typeof number.value !== "number") {
    return null;
  }
  const operator = flipped
    ? (FLIPPED[test.operator ?? ""] ?? test.operator ?? "")
    : (test.operator ?? "");
  const key = /[<>]/.test(operator) ? `${operator}${number.value}` : operator;
  if (number.value !== 1 && !/[<>]/.test(operator)) {
    return null;
  }
  if (SINGULAR_FIRST.has(key)) {
    return { counted, singularFirst: true, zero: key.startsWith("<") };
  }
  return PLURAL_FIRST.has(key)
    ? { counted, singularFirst: false, zero: key.startsWith(">") }
    : null;
}

function isShown(node: Node) {
  let held = node;
  let inOptions = false;
  for (let holder = node.parent; holder; holder = holder.parent) {
    switch (holder.type) {
      case "JSXExpressionContainer": {
        const owner = holder.parent;
        return (
          !inOptions &&
          (owner?.type === "JSXElement" ||
            owner?.type === "JSXFragment" ||
            (owner?.type === "JSXAttribute" &&
              COPY_ATTRIBUTES.includes(attributeName(owner) ?? "")))
        );
      }
      case "CallExpression": {
        return (
          TOAST_CALLS.includes(calleeName(holder.callee)) &&
          holder.arguments?.includes(held)
        );
      }
      case "Property": {
        if (holder.value !== held) {
          return false;
        }
        inOptions = true;
        break;
      }
      case "ConditionalExpression": {
        if (holder.test === held) {
          return false;
        }
        break;
      }
      case "BinaryExpression": {
        if (holder.operator !== "+") {
          return false;
        }
        break;
      }
      default: {
        if (!PASSED.has(holder.type) && holder.type !== "ObjectExpression") {
          return false;
        }
      }
    }
    held = holder;
  }
  return false;
}

function wordBefore(node: Node) {
  const holder = node.parent;
  if (holder?.type === "TemplateLiteral") {
    const index = holder.expressions?.indexOf(node) ?? -1;
    const before = cookedOf(holder.quasis?.[index] ?? { type: "" }) ?? "";
    return /(\p{L}+)$/u.exec(before)?.[1] ?? null;
  }
  const siblings = holder?.parent?.children ?? [];
  const previous = siblings[siblings.indexOf(holder ?? node) - 1];
  const text = previous?.type === "JSXText" ? stringOf(previous) : null;
  return /(\p{L}+)(?:[^\S\n]*\n\s*)?$/u.exec(text ?? "")?.[1] ?? null;
}

function argumentName(counted: Node | undefined) {
  const name =
    counted?.type === "MemberExpression"
      ? nameOf(counted.property)
      : nameOf(counted);
  return name && name !== "length" && name !== "size" ? name : "count";
}

export const noHandBuiltPlurals = ratcheted(
  {},
  ({ report, source }): Visitor => ({
    ConditionalExpression(node: Node) {
      const comparison = comparisonOf(node.test);
      const yes = literalOf(node.consequent);
      const no = literalOf(node.alternate);
      if (!comparison || yes === null || no === null) {
        return;
      }
      const { counted, singularFirst, zero } = comparison;
      const [singular, plural] = singularFirst ? [yes, no] : [no, yes];
      if (!isPair(singular, plural) || !isShown(node) || !counted) {
        return;
      }
      const word = singular.trim() ? null : wordBefore(node);
      const one = singular.trim() || word;
      const other = singular.trim() ? plural.trim() : `${word}${plural.trim()}`;
      const name = argumentName(counted);
      const example = one
        ? `, such as {${name}, plural, one {${one}} other {${other}}}`
        : "";
      report({
        message: `${source.getText(node).replaceAll(/\s+/g, " ")} builds the plural by hand${zero ? " and gives 0 the singular" : ""}, and many languages have more than two plural forms. Write one message with a plural argument${example}, or pick the form with new Intl.PluralRules(locale).select(${source.getText(counted).replaceAll(/\s+/g, " ")}).`,
        node,
      });
    },
  }),
);
