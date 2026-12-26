import {
  attributeName,
  type Node,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  classAttribute,
  utilityOf,
  tokensOf,
  variantsOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  classesOn,
  describe,
  expressionOf,
  FIELDS,
  holders,
  hostTag,
  isHost,
  keyOf,
  MOTION,
  styleSets,
  writtenClasses,
} from "../lib/elements.ts";
import {
  DESCENDANTS,
  CHILDREN,
  addClass,
  displayOf,
  isColumn,
  isFlex,
  isOneLineRow,
  layoutParent,
  lays,
  unvaried,
} from "../lib/flex.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const CLIPS =
  /^(?:overflow-(?:x-)?(?:auto|clip|hidden|scroll)|overflow-y-(?:auto|hidden|scroll)|truncate|line-clamp-(?!none$).+|\[overflow(?:-[xy])?:(?:auto|clip|hidden|scroll)\])$/;

const ONE_LINE =
  /^(?:whitespace-(?:nowrap|pre)|text-nowrap|truncate|line-clamp-(?!none$).+|\[(?:white-space|text-wrap(?:-mode)?):(?:nowrap|pre)\])$/;

const CLIP_STYLES = new Set(["overflow", "overflowX", "overflowY"]);

const ONE_LINE_STYLES = new Set(["textWrap", "textWrapMode", "whiteSpace"]);

const CLAMPED =
  "WebkitLineClamp only clamps a box that also has display: -webkit-box, a vertical box-orient and overflow: hidden.";

const ELLIPSIS_CLIPS = /^overflow-(?:x-)?(?:hidden|auto|scroll)$/;

const NOWRAP = /^(?:whitespace-(?:nowrap|pre)|text-nowrap)$/;

const BREAKS = /^(?:break-words|wrap-break-word|\[overflow-wrap:break-word\])$/;

const SCROLLS =
  /^(?:truncate|line-clamp-(?!none$).+|overflow-(?:[xy]-)?(?:auto|hidden|scroll))$/;

const BOUNDED =
  /^(?:w-(?!auto$|fit$|min$|max$).+|max-w-(?!none$).+|size-(?!auto$).+)$/;

const HELD =
  /^(?:min-w-(?!auto$|min$|max$|fit$).+|shrink-0|flex-shrink-0|shrink-\[0\]|flex-none|flex-\[[\d.]+_0(?:_.*)?\])$/;

const SCROLLS_ACROSS = /^overflow-(?:x-)?(?:auto|scroll)$/;

const STRETCH_STOPPED = /^items-(?!stretch$|normal$).+$/;

const SELF_STOPPED = /^(?:self-(?!stretch$|auto$).+|m[xlrse]?-auto)$/;

const CONTAINED =
  /^(?:@container(?:-size)?(?:\/.+)?|contain-(?:size|inline-size|strict)|\[container-type:(?:inline-)?size\]|\[contain:[^\]]*(?:size|strict)[^\]]*\])$/;

const ITEM_STYLES = new Set([
  "contain",
  "container",
  "containerType",
  "flex",
  "flexShrink",
  "inlineSize",
  "maxInlineSize",
  "maxWidth",
  "minInlineSize",
  "minWidth",
  "position",
  "width",
]);

const LAYOUT_STYLES = new Set([
  "alignItems",
  "display",
  "flexDirection",
  "flexFlow",
  "flexWrap",
  "overflow",
  "overflowX",
]);

const STEPS = 8;

function isDynamic(child: Node): boolean {
  if (child.type === "JSXElement") {
    return (
      child.openingElement !== undefined &&
      hostTag(child.openingElement) !== null &&
      (child.children ?? []).some(isDynamic)
    );
  }
  const held =
    child.type === "JSXExpressionContainer" ? child.expression : null;
  return !(
    !held ||
    held.type === "JSXEmptyExpression" ||
    held.type === "Literal" ||
    (held.type === "TemplateLiteral" && (held.expressions ?? []).length === 0)
  );
}

function ellipsisMissing(node: Node, classes: string[]) {
  const utilities = classes.map(utilityOf);
  return [
    utilities.some((utility) => CLIPS.test(utility)) ||
    styleSets(node, CLIP_STYLES)
      ? ""
      : "overflow-hidden",
    utilities.some((utility) => ONE_LINE.test(utility)) ||
    styleSets(node, ONE_LINE_STYLES)
      ? ""
      : "whitespace-nowrap",
  ].filter(Boolean);
}

function clampStyle(node: Node) {
  const written = expressionOf(attributeOf(node, "style"));
  const style = /^TS(?:As|Satisfies)Expression$/.test(written?.type ?? "")
    ? written?.expression
    : written;
  return style?.type === "ObjectExpression" ? (style.properties ?? []) : [];
}

function holds(tokens: string[], variants: RegExp) {
  return tokens.some(
    (token) =>
      HELD.test(utilityOf(token)) &&
      variantsOf(token).some((variant) => variants.test(variant)),
  );
}

function wrapping(base: string[]) {
  if (base.includes("truncate")) {
    return { breaks: false, word: "truncate" };
  }
  if (
    base.includes("text-ellipsis") &&
    base.some((utility) => ELLIPSIS_CLIPS.test(utility)) &&
    base.some((utility) => NOWRAP.test(utility))
  ) {
    return { breaks: false, word: "text-ellipsis" };
  }
  const word = base.find((utility) => BREAKS.test(utility));
  return word ? { breaks: true, word } : null;
}

export const completeTruncation = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ options: { functions }, report }): Visitor => {
    const conditionalLayout = (opening: Node) =>
      classesOn(opening, functions).strings.some(
        ({ conditional, text }) =>
          conditional &&
          unvaried(tokensOf(text)).some(
            (utility) =>
              isFlex(utility) ||
              utility === "truncate" ||
              utility === "text-ellipsis" ||
              BREAKS.test(utility) ||
              ELLIPSIS_CLIPS.test(utility) ||
              NOWRAP.test(utility),
          ),
      );
    const read = (opening: Node) =>
      isHost(opening, MOTION) && !conditionalLayout(opening)
        ? writtenClasses(opening, functions)
        : null;
    const reported = new Set<Node>();

    const blockified = (opening: Node) => {
      const holder = layoutParent(opening);
      const tokens = holder && read(holder);
      return holder !== undefined && tokens !== null && tokens !== undefined
        ? lays(displayOf(holder, tokens))
        : false;
    };

    const itemOf = (start: Node, tokens: string[]) => {
      let item = start;
      let classes = tokens;
      for (let step = 0; step < STEPS; step++) {
        const base = unvaried(classes);
        if (
          base.some(
            (utility) => utility === "absolute" || utility === "fixed",
          ) ||
          classes.some((token) => {
            const utility = utilityOf(token);
            return BOUNDED.test(utility) || CONTAINED.test(utility);
          }) ||
          styleSets(item, ITEM_STYLES)
        ) {
          return null;
        }
        const holder = layoutParent(item);
        const outer = holder && read(holder);
        if (!holder || !outer || styleSets(holder, LAYOUT_STYLES)) {
          return null;
        }
        let display = displayOf(holder, outer);
        if (
          (display === "inline" || display === "inline-block") &&
          blockified(holder)
        ) {
          display = "block";
        }
        if (
          step === 0 &&
          !lays(display) &&
          displayOf(item, classes).startsWith("inline")
        ) {
          return null;
        }
        if (isOneLineRow(display, outer)) {
          if (
            classes.some((token) => HELD.test(utilityOf(token))) ||
            holds(outer, CHILDREN) ||
            holders(item).some((above) =>
              holds(writtenClasses(above, functions) ?? [], DESCENDANTS),
            ) ||
            unvaried(outer).some((utility) => SCROLLS_ACROSS.test(utility))
          ) {
            return null;
          }
          if (!base.some((utility) => SCROLLS.test(utility))) {
            return item;
          }
        } else if (isFlex(display) && isColumn(outer)) {
          if (
            (unvaried(outer).some((utility) => STRETCH_STOPPED.test(utility)) &&
              !base.includes("self-stretch")) ||
            base.some((utility) => SELF_STOPPED.test(utility))
          ) {
            return null;
          }
        } else if (
          display !== "block" &&
          display !== "flow-root" &&
          display !== "list-item"
        ) {
          return null;
        }
        item = holder;
        classes = outer;
      }
      return null;
    };

    const checkWalk = (node: Node, classes: string[]) => {
      const found = wrapping(unvaried(classes));
      if (
        !found ||
        conditionalLayout(node) ||
        !isHost(node, MOTION) ||
        !(node.parent?.children ?? []).some(isDynamic)
      ) {
        return;
      }
      const item = itemOf(node, classes);
      if (!item || reported.has(item)) {
        return;
      }
      reported.add(item);
      const holder = layoutParent(item);
      const name =
        attributeName(holder && classAttribute(holder)) ?? "className";
      const inside = `the ${found.word} ${describe(node)} inside it`;
      let message = `This ${found.word} ${describe(node)} is a flex item that won't shrink below its longest word, so a long URL overflows the row instead of breaking. Add min-w-0.`;
      if (item !== node) {
        message = found.breaks
          ? `This ${describe(item)} is a flex item that won't shrink below the longest word of ${inside}, so a long URL overflows the row instead of breaking. Add min-w-0.`
          : `This ${describe(item)} is a flex item that won't shrink below the text of ${inside}, so long text overflows the row instead of truncating. Add min-w-0.`;
      }
      report({
        fix: addClass(item, "min-w-0", name, functions),
        message,
        node: item,
      });
    };

    return {
      JSXOpeningElement(node: Node) {
        const classes = writtenClasses(node, functions);
        if (!classes) {
          return;
        }
        const tag = hostTag(node);
        const ellipsis = classes.find(
          (token) => utilityOf(token) === "text-ellipsis",
        );
        const missing = ellipsisMissing(node, classes);
        if (ellipsis && tag && !FIELDS.has(tag) && missing.length > 0) {
          report({
            message: `${ellipsis} draws no ellipsis without ${missing.join(" and ")}. Write truncate, which sets all three.`,
            node,
          });
        }
        checkWalk(node, classes);
        const properties = clampStyle(node);
        const keys = new Set(properties.map(keyOf));
        const clamp = properties.find(
          (property) => keyOf(property) === "WebkitLineClamp",
        );
        if (
          !clamp ||
          keys.has(null) ||
          keys.has("display") ||
          classes
            .map(utilityOf)
            .some(
              (utility) =>
                utility.startsWith("line-clamp-") ||
                utility.includes("-webkit-box"),
            )
        ) {
          return;
        }
        const lines = String(valueNode(clamp)?.value);
        report({
          message: /^\d+$/.test(lines)
            ? `${CLAMPED} Write the line-clamp-${lines} class, which sets all four.`
            : `${CLAMPED} Add display: "-webkit-box", WebkitBoxOrient: "vertical" and overflow: "hidden" to this style.`,
          node: clamp,
        });
      },
    };
  },
);
