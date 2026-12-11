import {
  elementName,
  elementOf,
  type Node,
  stringOf,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  classAttribute,
  classStrings,
  constantsOf,
  tokensOf,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  styleSets,
  tagOf,
  textOf,
  writtenClasses,
} from "../lib/elements.ts";
import { fontSizeOf, fontSizes } from "../lib/font-size.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const HEADING = /^h([1-6])$/;

const OVERLINE =
  /^(?:sr-only|hidden|invisible|uppercase|font-.*mono.*|tracking-(?:wide|wider|widest|\[[^-].*\]))$/;

const LAYER =
  /(?:(?:Dialog|Modal|Sheet|Drawer|Popover|Tooltip|HoverCard|PreviewCard)(?:Content|Panel)?|Popup|Tabs?(?:Content|Panel))$/;

const REGIONS = new Set(["aside", "dialog", "footer", "nav"]);

const REGION_ROLES = new Set([
  "alertdialog",
  "complementary",
  "contentinfo",
  "dialog",
  "navigation",
  "tabpanel",
]);

const FONT_STYLES = new Set(["font", "fontSize"]);

interface Heading {
  level: number;
  node: Node;
  px: number;
  size: string;
}

function isRegion(opening: Node) {
  const tag = tagOf(opening);
  return tag
    ? REGIONS.has(tag) ||
        REGION_ROLES.has(textOf(attributeOf(opening, "role")) ?? "")
    : LAYER.test(elementName(elementOf(opening)).replaceAll(".", ""));
}

function groupOf(heading: Node) {
  let root = heading;
  for (let holder = heading.parent; holder; holder = holder.parent) {
    if (holder.type === "JSXElement" || holder.type === "JSXFragment") {
      root = holder;
      if (holder.openingElement && isRegion(holder.openingElement)) {
        break;
      }
    }
  }
  return root;
}

function conditionsOf(node: Node) {
  const branches = new Map<Node, Node>();
  let child = node;
  for (let holder = node.parent; holder; holder = holder.parent) {
    if (
      (holder.type === "ConditionalExpression" && holder.test !== child) ||
      (holder.type === "LogicalExpression" && holder.right === child) ||
      holder.type === "ArrayExpression" ||
      holder.type === "ObjectExpression"
    ) {
      branches.set(holder, child);
    }
    child = holder;
  }
  return branches;
}

function exclusive(first: Node, second: Node) {
  const own = conditionsOf(first);
  const other = conditionsOf(second);
  for (const [holder, branch] of own) {
    const taken = other.get(holder);
    if (taken !== undefined && taken !== branch) {
      return true;
    }
  }
  return (
    [...own.keys()].some((holder) => !other.has(holder)) &&
    [...other.keys()].some((holder) => !own.has(holder))
  );
}

function isBlank(child: Node) {
  const held =
    child.type === "JSXExpressionContainer" ? child.expression : child;
  return (
    held?.type === "JSXEmptyExpression" ||
    ((held?.type === "JSXText" || held?.type === "Literal") &&
      stringOf(held)?.trim() === "")
  );
}

function nextOpening(node: Node) {
  const siblings = node.parent?.children ?? [];
  const next = siblings
    .slice(siblings.indexOf(node) + 1)
    .find((sibling) => !isBlank(sibling));
  return next?.type === "JSXElement" ? next.openingElement : undefined;
}

function headingAbove(node: Node) {
  for (let holder = node.parent; holder; holder = holder.parent) {
    const opening = holder.openingElement;
    if (
      holder.type === "JSXElement" &&
      opening &&
      HEADING.test(tagOf(opening) ?? "")
    ) {
      return holder;
    }
  }
  return undefined;
}

export const headingSizeOrder = ratcheted(
  { functions: list(CLASS_FUNCTIONS), theme: list() },
  ({ file, options: { functions, theme }, project, report }): Visitor => {
    const scale = fontSizes(project, theme, file);
    const sizeOf = (token: string) => fontSizeOf(utilityOf(token), scale);
    const baseSize = (classes: string[]) => {
      const [size, ...others] = classes.filter(
        (token) =>
          variantsOf(token).length === 0 && Number.isFinite(sizeOf(token)),
      );
      return others.length === 0 ? size : undefined;
    };
    const isEyebrow = (node: Node, px: number) => {
      const next = nextOpening(node);
      const classes =
        next && !HEADING.test(tagOf(next) ?? "")
          ? writtenClasses(next, functions)
          : null;
      const size = classes ? baseSize(classes) : undefined;
      return size !== undefined && sizeOf(size) > px;
    };
    const groups = new Map<Node, Heading[]>();
    const resized = new Set<Node>();
    return {
      JSXElement(node: Node) {
        const opening = node.openingElement;
        if (!opening) {
          return;
        }
        const level = Number(HEADING.exec(tagOf(opening) ?? "")?.[1]);
        if (!level) {
          const heading = headingAbove(node);
          if (
            heading &&
            classStrings(
              valueNode(classAttribute(opening)),
              constantsOf(opening),
            )
              .flatMap(({ text }) => tokensOf(text))
              .some((token) => Number.isFinite(sizeOf(token)))
          ) {
            resized.add(heading);
          }
          return;
        }
        const classes = writtenClasses(opening, functions);
        if (
          !classes ||
          styleSets(opening, FONT_STYLES) ||
          classes.some((token) => OVERLINE.test(utilityOf(token)))
        ) {
          return;
        }
        const size = baseSize(classes);
        const px = size ? sizeOf(size) : Number.NaN;
        if (!size || isEyebrow(node, px)) {
          return;
        }
        const group = groupOf(node);
        const headings = groups.get(group) ?? [];
        headings.push({ level, node, px, size });
        groups.set(group, headings);
      },
      "Program:exit"() {
        for (const written of groups.values()) {
          const headings = written.filter(({ node }) => !resized.has(node));
          for (const lower of headings) {
            const upper = headings.find(
              (candidate) =>
                candidate.level < lower.level &&
                candidate.px < lower.px &&
                !exclusive(candidate.node, lower.node),
            );
            if (!upper) {
              continue;
            }
            const [utility] = utilityOf(lower.size).split("/");
            report({
              message: `<h${lower.level}> at ${lower.size} (${lower.px}px) is larger than the <h${upper.level}> on line ${upper.node.loc?.start.line} at ${upper.size} (${upper.px}px), but an <h${lower.level}> ranks below an <h${upper.level}>. Swap the two levels, or size the <h${upper.level}> at ${utility} or up.`,
              node: lower.node.openingElement ?? lower.node,
            });
          }
        }
      },
    };
  },
);
