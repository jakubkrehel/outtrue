import {
  attributeName,
  elementName,
  elementOf,
  lastName,
  nameOf,
  type Node,
  programOf,
  rootOf,
  stringOf,
  type Visitor,
} from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  classAttribute,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  describe,
  holders,
  hostTag,
  isHost,
  isMerged,
  MOTION,
  styleSets,
  textOf,
  writtenClasses,
} from "../lib/elements.ts";
import {
  addClass,
  displayOf,
  isFlex,
  isOneLineRow,
  layoutParent,
  unvaried,
} from "../lib/flex.ts";
import { resolveImport, sourceOf } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { matchesAny } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { themed } from "../lib/theme.ts";

const ICONS = [
  "lucide-react",
  "@heroicons/react",
  "@radix-ui/react-icons",
  "@tabler/icons-react",
  "@phosphor-icons/react",
  "react-icons",
  "@remixicon/react",
  "hugeicons-react",
  "@hugeicons/react",
  "iconoir-react",
  "react-feather",
  "@untitled-ui/icons-react",
  "@iconify/react",
  "@primer/octicons-react",
  "central-icons",
  "central-icons-*/*",
  "@central-icons-react/*",
];

const HELD =
  /^(?:shrink-0|flex-shrink-0|shrink-\[0\]|shrink|flex-shrink|flex-none|flex-\[[\d.]+_0(?:_.*)?\]|min-w-(?!0$|auto$).+|w-full|size-full|h-full|w-auto|size-auto|flex-1|flex-auto|grow|flex-grow)$/;

const OUT_OF_FLOW = /^(?:absolute|fixed|hidden|contents|sr-only)$/;

const NO_SHRINK = /^(?:shrink-0|flex-shrink-0|shrink-\[0\]|flex-none)$/;

const CHILDREN = /^(?:\*{1,2}|\[&.+\])$/;

const DESCENDANTS = /^(?:\*\*|\[&_.+\])$/;

const LENGTH = /^(?:\d+(?:\.\d+)?|px|\[\d*\.?\d+(?:px|r?em)\])$/;

const ZERO_BASIS =
  /^(?:flex-1|flex-\d+|flex-\[\d+\]|flex-\[\d+_\d+_0(?:%|px)?\]|basis-0|basis-\[0(?:%|px)?\])$/;

const BOUNDED = /^(?:w-|size-|max-w-)(?!full$|auto$|fit$|max$|min$|none$).+$/;

const NOWRAP = /^(?:whitespace-nowrap|text-nowrap|whitespace-pre)$/;

const SIZED =
  /^(?:(?:min-|max-)?w-(?!auto$|fit$|max$|min$|none$)|size-|overflow-|truncate$|contain-|@container)/;

const WRAPPERS = /(?:Provider|Context|Consumer)$/;

const COLUMN = /^flex-col(?:-reverse)?$/;

const REPLACED = new Set([
  "audio",
  "canvas",
  "embed",
  "iframe",
  "img",
  "object",
  "picture",
  "video",
]);

const TOGGLES = new Set(["checkbox", "radio"]);

const ITEM_STYLES = new Set([
  "display",
  "flex",
  "flexShrink",
  "minInlineSize",
  "minWidth",
  "position",
]);

const ROW_STYLES = new Set([
  "display",
  "flexDirection",
  "flexFlow",
  "flexWrap",
]);

const SVG_SELECTOR = /(?:^|[\s,>+~(])svg(?![\w-])/;

const SVG_HELD =
  /flex-shrink\s*:\s*0(?![\d.])|(?:^|[;\s{])flex\s*:\s*(?:none|0\s+0)\b|@apply[^;]*(?:^|\s)(?:shrink-0|flex-shrink-0|flex-none)(?:\s|;|$)/;

const RULE = /([^{}]*)\{([^{}]*)\}/g;

const OFFSET = /^(?:top|bottom|left|right|start|end|inset(?:-[xy])?)-/;

const PLACED = /^(?:relative|sticky|static)$/;

const ARITHMETIC = new Set(["-", "*", "/", "%", "**"]);

const NUMBER_CALLS = new Set(["Number", "parseFloat", "parseInt", "toFixed"]);

const LONG_TEXT = 16;

const NUMBER_LENGTH = 4;

const DEPTH = 4;

const svgHeld = themed((sheets) =>
  sheets.some((css) =>
    [...css.matchAll(RULE)].some(
      ([, selector = "", body = ""]) =>
        SVG_SELECTOR.test(selector) && SVG_HELD.test(body),
    ),
  ),
);

interface Child {
  node: Node;
  side?: { conditional: Node; branch: Node };
}

function childrenOf(nodes: Node[], side?: Child["side"]): Child[] {
  return nodes.flatMap((node): Child[] => {
    if (node.type === "JSXFragment") {
      return childrenOf(node.children ?? [], side);
    }
    if (node.type !== "JSXExpressionContainer") {
      return [{ node, ...(side && { side }) }];
    }
    const held = node.expression;
    if (!held || held.type === "JSXEmptyExpression") {
      return [];
    }
    if (held.type === "JSXElement" || held.type === "JSXFragment") {
      return childrenOf([held], side);
    }
    if (
      held.type === "LogicalExpression" &&
      held.operator === "&&" &&
      held.right
    ) {
      return branchOf(held.right, side);
    }
    if (held.type === "ConditionalExpression") {
      return [held.consequent, held.alternate].flatMap((branch) =>
        branch
          ? branchOf(branch, { branch, conditional: held })
          : ([] as Child[]),
      );
    }
    return [{ node: held, ...(side && { side }) }];
  });
}

function branchOf(node: Node, side?: Child["side"]): Child[] {
  return node.type === "JSXElement" || node.type === "JSXFragment"
    ? childrenOf([node], side)
    : [{ node, ...(side && { side }) }];
}

function apart(one: Child, other: Child) {
  return (
    one.side !== undefined &&
    other.side !== undefined &&
    one.side.conditional === other.side.conditional &&
    one.side.branch !== other.side.branch
  );
}

function sizeOf(base: string[]) {
  const size = base.find(
    (utility) => utility.startsWith("size-") && LENGTH.test(utility.slice(5)),
  );
  if (size) {
    return size;
  }
  const width = base.find(
    (utility) => utility.startsWith("w-") && LENGTH.test(utility.slice(2)),
  );
  const height = base.find(
    (utility) => utility.startsWith("h-") && LENGTH.test(utility.slice(2)),
  );
  return width && height ? `${height} ${width}` : null;
}

function isNumber(node: Node | undefined): boolean {
  switch (node?.type) {
    case "ChainExpression": {
      return isNumber(node.expression);
    }
    case "Literal": {
      return typeof node.value === "number";
    }
    case "MemberExpression": {
      return ["length", "size"].includes(lastName(node) ?? "");
    }
    case "UpdateExpression": {
      return true;
    }
    case "BinaryExpression": {
      return (
        ARITHMETIC.has(node.operator ?? "") ||
        (node.operator === "+" &&
          (isNumber(node.left) || isNumber(node.right)) &&
          ![node.left, node.right].some(
            (side) =>
              side?.type === "TemplateLiteral" ||
              (side?.type === "Literal" && typeof side.value === "string"),
          ))
      );
    }
    case "CallExpression": {
      const callee =
        node.callee?.type === "ChainExpression"
          ? node.callee.expression
          : node.callee;
      return (
        (callee?.type === "MemberExpression" &&
          nameOf(callee.object) === "Math") ||
        NUMBER_CALLS.has(lastName(callee) ?? "")
      );
    }
    default: {
      return false;
    }
  }
}

function isMap(node: Node) {
  return (
    node.type === "CallExpression" &&
    node.callee?.type === "MemberExpression" &&
    lastName(node.callee) === "map"
  );
}

export const noSquashedIcons = ratcheted(
  {
    functions: list(CLASS_FUNCTIONS),
    icons: list(ICONS),
    theme: list(),
  },
  ({
    file,
    options: { functions, icons, theme },
    project,
    report,
  }): Visitor => {
    let iconNames: Set<string> | undefined;
    let held: boolean | undefined;
    const read = (opening: Node) => writtenClasses(opening, functions);

    const isIcon = (opening: Node) => {
      if (!iconNames) {
        iconNames = new Set();
        for (const statement of programOf(opening).body ?? []) {
          const source =
            statement.type === "ImportDeclaration" ? sourceOf(statement) : null;
          const target =
            source === null ? null : resolveImport(file, source, project.alias);
          if (
            source !== null &&
            (matchesAny(source, icons) ||
              (target !== null && matchesAny(target, icons)))
          ) {
            for (const specifier of statement.specifiers ?? []) {
              const local = nameOf(specifier.local);
              if (local && statement.importKind !== "type") {
                iconNames.add(local);
              }
            }
          }
        }
      }
      const element = elementOf(opening);
      return (
        !WRAPPERS.test(elementName(element)) &&
        iconNames.has(
          (element?.type === "JSXMemberExpression"
            ? rootOf(element)
            : nameOf(element)) ?? "",
        )
      );
    };

    const textLength = (node: Node, depth: number): number => {
      if (depth > DEPTH) {
        return Number.POSITIVE_INFINITY;
      }
      switch (node.type) {
        case "JSXText":
        case "Literal": {
          return typeof node.value === "string"
            ? (stringOf(node) ?? "").replaceAll(/\s+/g, " ").trim().length
            : String(node.value ?? "").length;
        }
        case "JSXElement": {
          const opening = node.openingElement;
          const classes = opening ? read(opening) : null;
          if (
            !opening ||
            (classes &&
              unvaried(classes).some((utility) => OUT_OF_FLOW.test(utility)))
          ) {
            return 0;
          }
          return childrenOf(node.children ?? []).reduce(
            (sum, { node: child }) => sum + textLength(child, depth + 1),
            0,
          );
        }
        case "JSXFragment": {
          return childrenOf(node.children ?? []).reduce(
            (sum, { node: child }) => sum + textLength(child, depth + 1),
            0,
          );
        }
        case "ArrowFunctionExpression":
        case "FunctionExpression":
        case "ObjectExpression":
        case "ArrayExpression": {
          return 0;
        }
        case "TemplateLiteral": {
          return (node.expressions ?? []).length > 0
            ? Number.POSITIVE_INFINITY
            : (node.quasis ?? []).length;
        }
        default: {
          if (isMap(node)) {
            return 0;
          }
          if (isNumber(node)) {
            return NUMBER_LENGTH;
          }
          const [wrapped] =
            node.type === "CallExpression" ? (node.arguments ?? []) : [];
          return wrapped?.type === "JSXElement" ||
            wrapped?.type === "JSXFragment"
            ? textLength(wrapped, depth + 1)
            : Number.POSITIVE_INFINITY;
        }
      }
    };

    const presses = (child: Child) => {
      const { node } = child;
      if (node.type === "JSXElement" && node.openingElement) {
        const classes = read(node.openingElement);
        const base = unvaried(classes ?? []);
        if (
          !classes ||
          base.some(
            (utility) =>
              OUT_OF_FLOW.test(utility) ||
              ZERO_BASIS.test(utility) ||
              BOUNDED.test(utility),
          ) ||
          classes.some((token) => ZERO_BASIS.test(utilityOf(token))) ||
          (!isHost(node.openingElement, MOTION) &&
            base.some((utility) => OFFSET.test(utility)) &&
            !base.some((utility) => PLACED.test(utility)))
        ) {
          return false;
        }
      }
      return textLength(node, 0) >= LONG_TEXT;
    };

    const absorbs = ({ node }: Child) => {
      const classes =
        node.type === "JSXElement" && node.openingElement
          ? read(node.openingElement)
          : null;
      return (
        classes !== null &&
        classes.some((token) => ZERO_BASIS.test(utilityOf(token))) &&
        textLength(node, 0) >= LONG_TEXT
      );
    };

    const keepsContentWidth = (opening: Node, classes: string[]) => {
      const base = unvaried(classes);
      if (base.includes("min-w-max")) {
        return true;
      }
      if (classes.some((token) => SIZED.test(utilityOf(token)))) {
        return false;
      }
      const nowrap = base.some((utility) => NOWRAP.test(utility));
      const parent = layoutParent(opening);
      const outer = parent && hostTag(parent) ? read(parent) : null;
      const display = parent && outer ? displayOf(parent, outer) : "";
      if (
        outer &&
        isFlex(display) &&
        !outer.some((token) => COLUMN.test(utilityOf(token)))
      ) {
        return nowrap;
      }
      return (
        base.includes("w-max") ||
        (nowrap &&
          (base.includes("w-fit") ||
            (displayOf(opening, classes) === "inline-flex" &&
              !isFlex(display) &&
              !display.endsWith("grid"))))
      );
    };

    const kindOf = (opening: Node, base: string[]) => {
      const tag = hostTag(opening);
      if (tag === "svg") {
        return attributeOf(opening, "width") || sizeOf(base) ? "svg" : null;
      }
      if (!tag) {
        return isIcon(opening) ? "icon" : null;
      }
      const size = sizeOf(base);
      if (!size || REPLACED.has(tag) || base.includes("animate-pulse")) {
        return null;
      }
      if (tag === "input") {
        return TOGGLES.has(textOf(attributeOf(opening, "type")) ?? "")
          ? "toggle"
          : null;
      }
      const element = opening.parent;
      const text = (element?.children ?? []).reduce(
        (sum, child) => sum + textLength(child, 0),
        0,
      );
      if (text > 0 || ["select", "textarea"].includes(tag)) {
        return null;
      }
      return base.includes("rounded-full") ? "round" : "box";
    };

    const quietRow = (opening: Node, classes: string[]) => {
      const base = unvaried(classes);
      return (
        styleSets(opening, ROW_STYLES) ||
        isMerged(opening) ||
        keepsContentWidth(opening, classes) ||
        ((base.includes("absolute") || base.includes("fixed")) &&
          !base.some((utility) =>
            /^(?:w-|size-|inset-0$|inset-x-|max-w-)/.test(utility),
          )) ||
        classes.some(
          (token) =>
            NO_SHRINK.test(utilityOf(token)) &&
            variantsOf(token).some((variant) => CHILDREN.test(variant)),
        ) ||
        holders(opening).some((holder) =>
          (read(holder) ?? []).some(
            (token) =>
              NO_SHRINK.test(utilityOf(token)) &&
              variantsOf(token).some((variant) => DESCENDANTS.test(variant)),
          ),
        )
      );
    };

    const checkItem = (item: Child, siblings: Child[], attribute: string) => {
      const opening =
        item.node.type === "JSXElement" ? item.node.openingElement : undefined;
      const classes = opening && read(opening);
      if (!opening || !classes) {
        return;
      }
      const base = unvaried(classes);
      const kind = kindOf(opening, base);
      if (
        !kind ||
        classes.some((token) => HELD.test(utilityOf(token))) ||
        base.some((utility) => OUT_OF_FLOW.test(utility)) ||
        styleSets(opening, ITEM_STYLES)
      ) {
        return;
      }
      const others = siblings.filter(
        (sibling) => sibling !== item && !apart(item, sibling),
      );
      if (!others.some(presses) || others.some(absorbs)) {
        return;
      }
      if (kind === "svg" || kind === "icon") {
        held ??= svgHeld(project, theme, 0, file);
        if (held) {
          return;
        }
      }
      const size = sizeOf(base);
      const name =
        kind === "toggle"
          ? `<input type="${textOf(attributeOf(opening, "type")) ?? ""}">`
          : describe(opening);
      report({
        fix: addClass(opening, "shrink-0", attribute, functions),
        message:
          kind === "round"
            ? `${name} with ${size ?? ""} rounded-full squeezes into an oval when the text beside it runs long, because flex items shrink by default. Add shrink-0.`
            : `${name} shrinks below ${size ?? "its size"} when the text beside it runs long, because flex items shrink by default. Add shrink-0.`,
        node: opening,
      });
    };

    return {
      JSXOpeningElement(node: Node) {
        const classes = isHost(node, MOTION) ? read(node) : null;
        if (
          !classes ||
          !isOneLineRow(displayOf(node, classes), classes) ||
          quietRow(node, classes)
        ) {
          return;
        }
        const children = childrenOf(node.parent?.children ?? []);
        const attribute = attributeName(classAttribute(node)) ?? "className";
        for (const child of children) {
          checkItem(child, children, attribute);
        }
      },
    };
  },
);
