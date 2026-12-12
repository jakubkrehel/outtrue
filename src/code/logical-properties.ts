import { join } from "node:path";

import {
  elementName,
  elementOf,
  type Node,
  programOf,
  stringOf,
  valueNode,
} from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  classSites,
  tokenFix,
  tokensOf,
  utilityOf,
  variantOf,
  variantsOf,
} from "../lib/classes.ts";
import { attributeOf, expressionOf, keyOf, textOf } from "../lib/elements.ts";
import { isFrom, sourceOf } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindVersion } from "../lib/tailwind.ts";

const SIDES: [RegExp, string, string, string, number][] = [
  [/^((?:scroll-)?[mp])l(?=-)/, "$1s", "left", "$1r", 303],
  [/^((?:scroll-)?[mp])r(?=-)/, "$1e", "right", "$1l", 303],
  [/^left(?=-)/, "start", "left", "right", 303],
  [/^right(?=-)/, "end", "right", "left", 303],
  [/^text-left$/, "text-start", "left", "text-right", 301],
  [/^text-right$/, "text-end", "right", "text-left", 301],
  [/^(float|clear)-left$/, "$1-start", "left", "$1-right", 304],
  [/^(float|clear)-right$/, "$1-end", "right", "$1-left", 304],
  [/^border-l(?=-|$)/, "border-s", "left", "border-r", 303],
  [/^border-r(?=-|$)/, "border-e", "right", "border-l", 303],
  [/^rounded-tl(?=-|$)/, "rounded-ss", "top left", "rounded-tr", 303],
  [/^rounded-tr(?=-|$)/, "rounded-se", "top right", "rounded-tl", 303],
  [/^rounded-bl(?=-|$)/, "rounded-es", "bottom left", "rounded-br", 303],
  [/^rounded-br(?=-|$)/, "rounded-ee", "bottom right", "rounded-bl", 303],
  [/^rounded-l(?=-|$)/, "rounded-s", "left", "rounded-r", 303],
  [/^rounded-r(?=-|$)/, "rounded-e", "right", "rounded-l", 303],
];

const DIRECTED = /\b(?:ltr|rtl)\b/;

const SIDED = /\b(?:left|right)\b/;

const SIDE =
  /^(?:(?:top|bottom|center|middle|start|end)-)?(?:left|right)(?:-(?:top|bottom|center|middle|start|end))?$/;

const WORDS = /[A-Z]{2,}(?![a-z])|[A-Z]?[a-z]+/g;

const DIRECTION = /^(?:ltr|rtl)$/i;

const ACROSS = new Set([
  "insetInline",
  "insetInlineEnd",
  "insetInlineStart",
  "left",
  "right",
  "transform",
  "translate",
  "translateX",
  "x",
]);

const ANIMATED = [
  "animate",
  "exit",
  "initial",
  "whileDrag",
  "whileFocus",
  "whileHover",
  "whileInView",
  "whileTap",
];

const SHIFTS = /translate(?:X|3d)?\(|matrix/;

const CONDITIONAL = new Set([
  "ConditionalExpression",
  "LogicalExpression",
  "Property",
]);

const PHYSICAL =
  /^(?:left|right)-(?:1\/2|\[50%\])$|(?:^|-)safe(?:-|$)|safe-area/;

const CENTERED = /^(?:left|right)-(?:1\/2|\[50%\])$/;

const MOVED =
  /^(?:translate-(?:x-|\d|\[|\(|full$|px$)|origin-(?:(?:top|bottom)-)?(?:left|right)$|bg-(?:gradient|linear)-to-[tb]?[lr]$|slide-(?:in-from|out-to)-(?:left|right))/;

const TURNED = /^(?:rotate-(?!(?:0|45|90|180)$)|origin-\[)/;

const INSET = /^(?:left|right)-/;

const FILLS = /^(?:w|size)-(?:full|screen|[dls]vw)$/;

const WIDTH = /^(?:(?:max-|min-)?w|size)-/;

const FULL = /^(?:(?:max-|min-)?w|size)-(?:full|screen|none|[dls]vw)$/;

const PLAY = /(?:^|[^A-Z])Play(?![a-z])/;

const NUDGE = /^m[lr]-/;

const WRAPPERS = new Set([
  "ConditionalExpression",
  "JSXExpressionContainer",
  "LogicalExpression",
]);

const EMAIL = [
  "react-email",
  "@react-email",
  "jsx-email",
  "@jsx-email",
  "mjml-react",
  "@faire/mjml-react",
];

const INSETS: Record<string, string> = { end: "inset-e", start: "inset-s" };

function logical(token: string, level: number) {
  const variant = variantOf(token);
  const [, lead = "", utility = "", important = ""] =
    /^(!?-?)(.*?)(!?)$/.exec(token.slice(variant.length)) ?? [];
  if (
    variantsOf(token).some((name) => DIRECTED.test(name) || SIDED.test(name)) ||
    PHYSICAL.test(utility)
  ) {
    return null;
  }
  for (const [pattern, logicalSide, side, opposite, since] of SIDES) {
    if (pattern.test(utility)) {
      if (level < since) {
        return null;
      }
      const written = (level >= 402 && INSETS[logicalSide]) || logicalSide;
      return {
        fixed: `${variant}${lead}${utility.replace(pattern, written)}${important}`,
        mirrored: `${variant}${lead}${utility.replace(pattern, opposite)}${important}`,
        side,
        utility,
      };
    }
  }
  return null;
}

function namesSide(node: Node | undefined): boolean {
  switch (node?.type) {
    case "Literal": {
      const value = String(node.value);
      return SIDE.test(value) || DIRECTED.test(value);
    }
    case "Identifier": {
      return (String(node.name).match(WORDS) ?? []).some((word) =>
        DIRECTION.test(word),
      );
    }
    case "MemberExpression": {
      return namesSide(node.property);
    }
    case "CallExpression": {
      return namesSide(node.callee);
    }
    case "BinaryExpression":
    case "LogicalExpression": {
      return namesSide(node.left) || namesSide(node.right);
    }
    case "UnaryExpression": {
      return namesSide(node.argument);
    }
    default: {
      return false;
    }
  }
}

function sided(string: Node) {
  for (
    let child = string, holder = string.parent;
    holder;
    child = holder, holder = holder.parent
  ) {
    if (
      (holder.type === "Property" &&
        valueNode(holder) === child &&
        (SIDE.test(keyOf(holder) ?? "") ||
          (holder.parent?.properties ?? []).some((property) =>
            namesSide(valueNode(property)),
          ))) ||
      (holder.type === "ConditionalExpression" &&
        child !== holder.test &&
        namesSide(holder.test)) ||
      (holder.type === "LogicalExpression" &&
        child === holder.right &&
        namesSide(holder.left))
    ) {
      return true;
    }
  }
  return false;
}

function placed(opening: Node | undefined) {
  if (
    (opening?.attributes ?? []).some((attribute) =>
      SIDE.test(textOf(attribute) ?? ""),
    )
  ) {
    return true;
  }
  for (let holder = opening?.parent; holder; holder = holder.parent) {
    const { openingElement } = holder;
    if (
      holder.type === "JSXElement" &&
      openingElement &&
      DIRECTED.test(textOf(attributeOf(openingElement, "dir")) ?? "")
    ) {
      return true;
    }
  }
  return false;
}

function literals(node: Node | undefined): string[] | null {
  if (node?.type === "Literal") {
    return [String(node.value)];
  }
  if (node?.type === "ConditionalExpression") {
    const taken = literals(node.consequent);
    const other = literals(node.alternate);
    return taken && other ? [...taken, ...other] : null;
  }
  return null;
}

function shifts(property: Node) {
  const key = keyOf(property);
  return (
    key === null ||
    (ACROSS.has(key) &&
      !(
        key === "transform" &&
        literals(valueNode(property))?.every((value) => !SHIFTS.test(value))
      ))
  );
}

function slides(opening: Node | undefined) {
  if (!opening) {
    return false;
  }
  const style = expressionOf(attributeOf(opening, "style"));
  const held = /^TS(?:As|Satisfies)Expression$/.test(style?.type ?? "")
    ? style?.expression
    : style;
  return (
    (attributeOf(opening, "style") !== undefined &&
      (held?.type !== "ObjectExpression" ||
        (held.properties ?? []).some(shifts))) ||
    ANIMATED.some((name) => {
      const animated = expressionOf(attributeOf(opening, name));
      return (
        animated?.type === "ObjectExpression" &&
        (animated.properties ?? []).some(shifts)
      );
    })
  );
}

function alongside(one: Node, other: Node) {
  const above = new Set<Node>();
  for (let holder = one.parent; holder; holder = holder.parent) {
    above.add(holder);
  }
  let meeting = other.parent;
  for (; meeting && !above.has(meeting); meeting = meeting.parent) {
    if (CONDITIONAL.has(meeting.type)) {
      return false;
    }
  }
  if (!meeting || CONDITIONAL.has(meeting.type)) {
    return false;
  }
  for (
    let holder = one.parent;
    holder && holder !== meeting;
    holder = holder.parent
  ) {
    if (CONDITIONAL.has(holder.type)) {
      return false;
    }
  }
  return true;
}

function whole({ node, text }: { node: Node; text: string }) {
  const tokens = tokensOf(text);
  const quasis = node.type === "TemplateElement" ? node.parent?.quasis : [];
  const index = quasis?.indexOf(node) ?? -1;
  return tokens.filter(
    (_, position) =>
      !(position === 0 && index > 0 && !/^\s/.test(text)) &&
      !(
        position === tokens.length - 1 &&
        index !== -1 &&
        index < (quasis?.length ?? 0) - 1 &&
        !/\s$/.test(text)
      ),
  );
}

function playback(opening: Node | undefined) {
  if (
    !opening ||
    !(
      PLAY.test(elementName(elementOf(opening))) ||
      /^play\b/i.test(textOf(attributeOf(opening, "aria-label")) ?? "")
    )
  ) {
    return false;
  }
  let holder = opening.parent?.parent;
  while (holder && WRAPPERS.has(holder.type)) {
    holder = holder.parent;
  }
  return (
    (holder?.type !== "JSXElement" && holder?.type !== "JSXFragment") ||
    (holder.children ?? []).filter(
      (child) =>
        !(child.type === "JSXText" && (stringOf(child) ?? "").trim() === ""),
    ).length === 1
  );
}

function branches(node: Node) {
  const taken = new Map<Node, Node>();
  for (
    let child = node, holder = node.parent;
    holder;
    child = holder, holder = holder.parent
  ) {
    if (holder.type === "ConditionalExpression") {
      taken.set(holder, child);
    }
  }
  return taken;
}

function exclusive(one: Node, other: Node) {
  const taken = branches(one);
  return [...branches(other)].some(([conditional, branch]) => {
    const own = taken.get(conditional);
    return own !== undefined && own !== branch;
  });
}

function handled(tokens: string[]) {
  const utilities = tokens.map(utilityOf);
  const moved =
    utilities.some((utility) => MOVED.test(utility)) ||
    tokens.some(
      (token) =>
        variantsOf(token).length === 0 && TURNED.test(utilityOf(token)),
    );
  return (
    tokens.some((token) =>
      variantsOf(token).some((name) => DIRECTED.test(name)),
    ) ||
    utilities.some(
      (utility) => CENTERED.test(utility) || (moved && INSET.test(utility)),
    )
  );
}

function spans(tokens: string[]) {
  const utilities = tokens.map(utilityOf);
  return (
    tokens.some(
      (token) => variantsOf(token).length === 0 && FILLS.test(utilityOf(token)),
    ) &&
    utilities.every((utility) => !WIDTH.test(utility) || FULL.test(utility))
  );
}

function levelOf(version: [number, number] | undefined) {
  const [major = 0, minor = 0] = version ?? [];
  return major === 0 ? Number.NaN : major * 100 + minor;
}

function twinsOf(
  opening: Node | undefined,
  level: number,
  text: (node: Node) => string,
) {
  const element = opening?.parent;
  const parent = element?.parent;
  if (
    element?.type !== "JSXElement" ||
    (parent?.type !== "JSXElement" && parent?.type !== "JSXFragment")
  ) {
    return [];
  }
  const wordsOf = (node: Node) => text(node).match(/[^\s"'`]+/g) ?? [];
  const neutral = (node: Node) =>
    wordsOf(node)
      .map((word) => {
        const found = logical(word, level);
        return found ? [word, found.mirrored].toSorted().join("|") : word;
      })
      .toSorted()
      .join(" ");
  const own = neutral(element);
  return (parent.children ?? [])
    .filter(
      (sibling) =>
        sibling !== element &&
        sibling.type === "JSXElement" &&
        text(sibling) !== text(element) &&
        neutral(sibling) === own,
    )
    .map(wordsOf);
}

export const logicalProperties = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ file, options: { functions }, project: { root }, report, source }) => {
    let email: boolean | undefined;
    let level: number | undefined;
    const printed = (node: Node) => source.getText(node);
    return classSites(functions, (strings, { attribute, tokens }) => {
      const [first] = strings;
      if (!first) {
        return;
      }
      email ??= (programOf(first.node).body ?? []).some(
        (statement) =>
          statement.type === "ImportDeclaration" &&
          isFrom(sourceOf(statement) ?? "", EMAIL),
      );
      if (email || placed(attribute?.parent)) {
        return;
      }
      const nudged = playback(attribute?.parent);
      const sliding = slides(attribute?.parent);
      let twins: string[][] | undefined;
      const elsewhere = [...tokens];
      for (const token of strings.flatMap(({ text }) => tokensOf(text))) {
        const index = elsewhere.indexOf(token);
        if (index !== -1) {
          elsewhere.splice(index, 1);
        }
      }
      for (const string of strings) {
        const together = [
          ...elsewhere,
          ...strings
            .filter((other) => !exclusive(string.node, other.node))
            .flatMap(({ text }) => tokensOf(text)),
        ];
        if (handled(together) || sided(string.node)) {
          continue;
        }
        const full = spans(together);
        const written = tokensOf(string.text);
        for (const token of whole(string)) {
          level ??= levelOf(tailwindVersion(join(root, file)));
          const found = logical(token, level);
          if (
            !found ||
            written.includes(found.mirrored) ||
            strings.some(
              (other) =>
                other !== string &&
                tokensOf(other.text).includes(found.mirrored) &&
                alongside(string.node, other.node),
            ) ||
            (full && /^(?:left|right)-0$/.test(found.utility)) ||
            (sliding && INSET.test(found.utility)) ||
            (nudged && NUDGE.test(found.utility))
          ) {
            continue;
          }
          twins ??= twinsOf(attribute?.parent, level, printed);
          if (twins.some((words) => words.includes(found.mirrored))) {
            continue;
          }
          report({
            fix: tokenFix(string, { [token]: found.fixed }),
            message: `${token} is the ${found.side} side in every language, so it lands on the wrong side in a right-to-left layout. Write ${found.fixed}.`,
            node: string.node,
          });
        }
      }
    });
  },
);
