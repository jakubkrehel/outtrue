import {
  elementName,
  elementOf,
  lastName,
  type Node,
  programOf,
  rootOf,
  statementsOf,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  type ClassString,
  classAttribute,
  classStrings,
  constantsOf,
  tokenFix,
  tokensOf,
  utilityOf,
  variantOf,
  variantsOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  childElements,
  describe,
  expressionOf,
  hasSpread,
  holders,
  hostTag,
  isHost,
  isOn,
  MOTION,
  styleSets,
  textOf,
  writtenClasses,
} from "../lib/elements.ts";
import { localsOf, sourceOf } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

interface Written {
  string: ClassString;
  token: string;
}

const DEVICE =
  /^(?:(?:max-|min-)?(?:\d*xs|sm|md|lg|\d*xl)|(?:max|min)-\[.+\]|@.+|\[@(?:media|supports).+\]|supports-.+|(?:any-)?(?:pointer-(?:fine|coarse|none)|hover-(?:hover|none))|dark|light|portrait|landscape|motion-safe|motion-reduce|contrast-(?:more|less)|(?:not-)?forced-colors|rtl|ltr)$/;

const WITHIN = /focus-within|has-.*focus|\[.*focus/;

const STATE =
  /focus|open|expanded|selected|checked|state=|highlighted|pressed|current/;

const NEGATED = /not[-(]/;

const ZERO = /^opacity-(?:0|\[(?:0+(?:\.0*)?|\.0+)%?\])$/;

const PRESENCE =
  /^(opacity|(?:max-)?[hw]|size|scale(?:-[xy])?|translate(?:-[xy])?)-/;

const SHOWN =
  /^(?:block|contents|flex|flow-root|grid|inline(?:-block|-flex|-grid|-table)?|list-item|table|visible)$/;

const NATIVE = new Set(["button", "iframe", "select", "summary", "textarea"]);

const DISABLEABLE = new Set(["button", "input", "select", "textarea"]);

const CONTROL =
  /(?:(?:Button|Checkbox|Input|Link|Switch|Textarea|Toggle|Trigger)(?:Base|Primitive)?|(?:Checkbox|Radio|Switch)(?:Primitive)?\.Root|Slider(?:Primitive)?\.Thumb|Tabs(?:Primitive)?\.Tab)$/;

const NOT_A_CONTROL =
  /(?:ContextMenu|HoverCard|PreviewCard)(?:Primitive)?\.?Trigger$/;

const LINK = /Link(?:Base|Primitive)?$/;

const ICON_SET = /icons|lucide|feather/i;

const ELSEWHERE = /(?:Content|Popup|Portal|Positioner)$/;

const FOCUS_HANDLER = /^(?:on:?focus|whileFocus)/i;

const ANIMATED = [
  "animate",
  "exit",
  "initial",
  "variants",
  "whileDrag",
  "whileHover",
  "whileInView",
  "whileTap",
];

const OPACITY = new Set(["opacity"]);

const unnamed = (variant: string) => variant.replace(/\/[\w-]+$/, "");

const isDevice = (variant: string) => DEVICE.test(variant);

const isHover = (variant: string) =>
  /hover/.test(unnamed(variant)) &&
  !isDevice(variant) &&
  !NEGATED.test(variant);

const isState = (variant: string) =>
  STATE.test(unnamed(variant)) && !NEGATED.test(variant);

const isRest = (token: string) => variantsOf(token).every(isDevice);

const kindOf = (token: string) => PRESENCE.exec(utilityOf(token))?.[1];

function isReveal(token: string) {
  const utility = utilityOf(token);
  return utility.startsWith("opacity-") && !ZERO.test(utility);
}

function revealsOnFocus(token: string) {
  const variants = variantsOf(token);
  return (
    isReveal(token) &&
    variants.some(isState) &&
    !variants.some((variant) => isHover(variant) && !isState(variant))
  );
}

function isRestHidden(tokens: string[]) {
  return (
    tokens.some(
      (token) =>
        variantsOf(token).length === 0 &&
        ["hidden", "invisible"].includes(utilityOf(token)),
    ) &&
    !tokens.some(
      (token) =>
        variantsOf(token).length > 0 &&
        isRest(token) &&
        SHOWN.test(utilityOf(token)),
    )
  );
}

function visibleTokens(opening: Node) {
  return classStrings(
    valueNode(classAttribute(opening)),
    constantsOf(opening),
  ).flatMap(({ text }) => tokensOf(text));
}

function alwaysTokens(opening: Node) {
  const root = valueNode(classAttribute(opening));
  return root
    ? classStrings(root, constantsOf(opening))
        .filter((string) => conditionsOf(string, root)?.length === 0)
        .flatMap(({ text }) => tokensOf(text))
    : [];
}

function tabIndexOf(opening: Node) {
  const attribute = attributeOf(opening, "tabIndex");
  if (!attribute) {
    return undefined;
  }
  const held = expressionOf(attribute);
  const negative = held?.type === "UnaryExpression" && held.operator === "-";
  const literal = negative ? held.argument : held;
  const value =
    literal?.type === "Literal" ? Number(literal.value) : Number.NaN;
  return negative ? -value : value;
}

function isDisabled(opening: Node) {
  const disabled = attributeOf(opening, "disabled");
  const held = expressionOf(disabled);
  return (
    disabled !== undefined &&
    (!held || (held.type === "Literal" && held.value !== false))
  );
}

function isFocusable(opening: Node): boolean {
  const tabIndex = tabIndexOf(opening);
  const tag = hostTag(opening);
  if (
    hasSpread(opening) ||
    Number.isNaN(tabIndex) ||
    (tabIndex ?? 0) < 0 ||
    (isDisabled(opening) && (tag === null || DISABLEABLE.has(tag)))
  ) {
    return false;
  }
  if (tag === null) {
    return isControl(opening);
  }
  const editable = attributeOf(opening, "contentEditable");
  return (
    tabIndex !== undefined ||
    NATIVE.has(tag) ||
    (tag === "a" && attributeOf(opening, "href") !== undefined) ||
    (tag === "input" && textOf(attributeOf(opening, "type")) !== "hidden") ||
    ((tag === "audio" || tag === "video") &&
      isOn(attributeOf(opening, "controls"))) ||
    (isOn(editable) && textOf(editable) !== "false")
  );
}

function importOf(opening: Node) {
  const name = rootOf(elementOf(opening));
  const declaration = (programOf(opening).body ?? []).find(
    (statement) =>
      statement.type === "ImportDeclaration" &&
      localsOf(statement).includes(name ?? ""),
  );
  return declaration ? sourceOf(declaration) : null;
}

function isControl(opening: Node) {
  const name = elementName(elementOf(opening));
  if (isOn(attributeOf(opening, "asChild"))) {
    const only = opening.parent ? childElements(opening.parent) : null;
    const child = only?.length === 1 ? only[0]?.openingElement : undefined;
    return child !== undefined && isFocusable(child);
  }
  return (
    CONTROL.test(name) &&
    !NOT_A_CONTROL.test(name) &&
    (!LINK.test(name) ||
      ["href", "to"].some((attribute) => attributeOf(opening, attribute))) &&
    !ICON_SET.test(importOf(opening) ?? "")
  );
}

function handlesFocus(opening: Node) {
  return (opening.attributes ?? []).some(
    (attribute) =>
      attribute.type === "JSXAttribute" &&
      typeof attribute.name === "object" &&
      FOCUS_HANDLER.test(elementName(attribute.name)),
  );
}

function isRemoved(opening: Node) {
  return (
    isOn(attributeOf(opening, "inert")) ||
    isOn(attributeOf(opening, "hidden")) ||
    handlesFocus(opening)
  );
}

function elementsIn(node: Node | null | undefined): Node[] {
  switch (node?.type) {
    case "JSXElement": {
      return [node];
    }
    case "JSXFragment": {
      return (node.children ?? []).flatMap(elementsIn);
    }
    case "JSXExpressionContainer":
    case "ChainExpression":
    case "TSAsExpression":
    case "TSNonNullExpression":
    case "TSSatisfiesExpression": {
      return elementsIn(node.expression);
    }
    case "ConditionalExpression": {
      return [...elementsIn(node.consequent), ...elementsIn(node.alternate)];
    }
    case "LogicalExpression": {
      return [...elementsIn(node.left), ...elementsIn(node.right)];
    }
    case "ArrayExpression": {
      return (node.elements ?? []).flatMap(elementsIn);
    }
    case "CallExpression": {
      return lastName(node.callee) === "createPortal"
        ? []
        : (node.arguments ?? []).flatMap(elementsIn);
    }
    case "ArrowFunctionExpression":
    case "FunctionExpression": {
      return statementsOf(node).flatMap(elementsIn);
    }
    case "ReturnStatement": {
      return elementsIn(node.argument);
    }
    default: {
      return [];
    }
  }
}

function focusableInside(element: Node): Node | null {
  for (const child of (element.children ?? []).flatMap(elementsIn)) {
    const opening = child.openingElement;
    if (
      !opening ||
      isRemoved(opening) ||
      ELSEWHERE.test(elementName(elementOf(opening))) ||
      isRestHidden(alwaysTokens(opening))
    ) {
      continue;
    }
    const found = isFocusable(opening) ? opening : focusableInside(child);
    if (found) {
      return found;
    }
  }
  return null;
}

function revealsInside(token: string) {
  const variants = variantsOf(token);
  return (
    variants.some((variant) => WITHIN.test(variant)) ||
    (variants.some((variant) => variant === "*" || variant === "**") &&
      variants.some((variant) => variant.includes("focus")))
  );
}

function isHandledAbove(opening: Node) {
  return holders(opening).some(
    (holder) =>
      isRemoved(holder) ||
      isRestHidden(alwaysTokens(holder)) ||
      visibleTokens(holder).some(revealsInside),
  );
}

function conditionsOf(string: ClassString, root: Node) {
  const tests: Node[] = [];
  let current: Node | undefined = string.node;
  while (current && current !== root) {
    const holder: Node | undefined = current.parent;
    if (holder?.type === "ConditionalExpression" && holder.test) {
      tests.push(holder.test);
    } else if (holder?.type === "LogicalExpression") {
      const other = holder.left === current ? holder.right : holder.left;
      tests.push(...(other ? [other] : []));
    } else if (holder?.type === "Property") {
      const value = valueNode(holder);
      tests.push(...(value && value !== current ? [value] : []));
    }
    current = holder;
  }
  return current === root ? tests : null;
}

function unitsOf(opening: Node, root: Node) {
  const strings = classStrings(root, constantsOf(opening));
  const always = strings.filter(
    (string) => conditionsOf(string, root)?.length === 0,
  );
  return [...strings.map((string) => [string]), []].map((unit) =>
    [...new Set([...unit, ...always])].flatMap((string) =>
      tokensOf(string.text).map((token) => ({ string, token })),
    ),
  );
}

function pairIn(unit: Written[]) {
  const hide = unit.find(
    ({ token }) => ZERO.test(utilityOf(token)) && isRest(token),
  );
  const reveal = unit.find(
    ({ token }) =>
      isReveal(token) &&
      variantsOf(token).some(isHover) &&
      !variantsOf(token).some(isState),
  );
  return hide && reveal ? { hide, reveal } : null;
}

function mirrored(tokens: string[], reveal: string) {
  const chain = variantOf(reveal);
  const hidden = new Set(tokens.filter(isRest).map(kindOf));
  return [
    ...new Set(
      tokens
        .filter(
          (token) =>
            variantOf(token) === chain &&
            kindOf(token) !== undefined &&
            hidden.has(kindOf(token)),
        )
        .map((token) => token.slice(chain.length)),
    ),
  ];
}

export const revealOnFocus = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({ options: { functions }, report, source }): Visitor => ({
    JSXOpeningElement(node: Node) {
      const classes = writtenClasses(node, functions);
      const root = valueNode(classAttribute(node));
      if (
        !classes ||
        !root ||
        classes.some(
          (token) => revealsOnFocus(token) || /^peer(?:\/|$)/.test(token),
        )
      ) {
        return;
      }
      const found = unitsOf(node, root)
        .map((unit) => {
          const tokens = unit.map(({ token }) => token);
          return { pair: isRestHidden(tokens) ? null : pairIn(unit), tokens };
        })
        .find(({ pair }) => pair);
      const pair = found?.pair;
      if (
        !found ||
        !pair ||
        isRemoved(node) ||
        styleSets(node, OPACITY) ||
        ANIMATED.some((name) => attributeOf(node, name)) ||
        isHandledAbove(node) ||
        classStrings(root, constantsOf(node))
          .flatMap((string) => conditionsOf(string, root) ?? [])
          .some((test) => /focus/i.test(source.getText(test)))
      ) {
        return;
      }
      const self = isFocusable(node);
      const inside =
        !isHost(node, MOTION) || !node.parent
          ? null
          : focusableInside(node.parent);
      if (!self && !inside) {
        return;
      }
      const prefix = variantOf(pair.hide.token);
      const state = inside ? "focus-within" : "focus-visible";
      const fix = mirrored(found.tokens, pair.reveal.token)
        .map((utility) => `${prefix}${state}:${utility}`)
        .join(" ");
      report({
        fix: tokenFix(pair.reveal.string, {
          [pair.reveal.token]: `${pair.reveal.token} ${fix}`,
        }),
        message: `This ${describe(node)} stays at ${pair.hide.token} until ${pair.reveal.token}, so Tab can land on ${self || !inside ? "it" : `the ${describe(inside)} inside it`} while it can't be seen. Add ${fix}.`,
        node,
      });
    },
  }),
);
