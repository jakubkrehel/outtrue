import {
  attributeName,
  COMPONENT_WRAPPERS,
  elementName,
  elementOf,
  FUNCTIONS,
  lastName,
  nameOf,
  type Node,
  programOf,
  rootOf,
  statementsOf,
  type Visitor,
} from "../lib/ast.ts";
import { bindingOf } from "../lib/bindings.ts";
import {
  attributeOf,
  expressionOf,
  hasSpreadAfter,
  isOn,
  hostTag,
  textOf,
} from "../lib/elements.ts";
import { localsOf, sourceOf } from "../lib/imports.ts";
import { ratcheted } from "../lib/ratchet.ts";

const ENTERS = ["onMouseEnter", "onMouseOver"];

const LEAVES = ["onMouseLeave", "onMouseOut"];

const GUARDED = /pointerType|matchMedia|\(\s*hover|firesTouchEvents/;

const TOUCH_AWARE =
  /pointerType|firesTouchEvents|maxTouchPoints|["'](?:on)?touch(?:start|end|cancel)["']|\bonTouch(?:Cancel|End|Start)\b|\(\s*(?:any-)?(?:hover|pointer)\s*:|\b(?:any-)?pointer-(?:coarse|fine|none):|\b(?:can|has|supports)Hover|\bis(?:Touch|Hoverable)|hover(?:able|Capable)\b/;

const ON_TAP = /^on(?:Click|Focus|Mouse(?:Down|Up)|Pointer|Touch)/;

const PLAIN = new Set([
  "AssignmentExpression",
  "CallExpression",
  "UpdateExpression",
  "VariableDeclaration",
]);

const UNSEEN = /^(?:on[A-Z]|aria-|(?:disabled|key|prefetch|ref)$)/;

const CHILD = new Set(["JSXElement", "JSXFragment"]);

const CONTROLS = new Set([
  "a",
  "area",
  "button",
  "details",
  "embed",
  "iframe",
  "input",
  "label",
  "select",
  "summary",
  "textarea",
]);

const ACTIVE =
  /^(?:href|tabIndex|contentEditable|on(?:Change|Click|Input|Key|Mouse(?:Down|Up)|Pointer(?:Down|Up)|Submit|Touch))/;

const ROLES = new Set([
  "button",
  "checkbox",
  "combobox",
  "link",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
  "radio",
  "slider",
  "spinbutton",
  "switch",
  "tab",
  "textbox",
]);

const CONTROL_NAMES =
  /Action|Button|Checkbox|Close|Combobox|Control|Dialog|Dropdown|Field|Form(?!at)|Input|Link|Menu|Option|Picker|Popover|Radio|Select|Slider|Switch|Tab(?:s|List)?$|Toggle|Toolbar|Trigger/;

const PASSIVE =
  /^on(?:Animation|Error|Exit|Hover|Layout|Load|Mouse(?:Enter|Leave|Move|Out|Over)|Pointer(?:Enter|Leave|Move|Out|Over)|Transition|Update|Viewport)/;

const STYLING =
  /^(?:animate|class|className|color|data-[\w-]+|exit|fill|initial|opacity|size|src|stroke|style|transition|variant|variants|while[A-Z]\w*)$/;

const DECORATIVE = /^Icon|(?:Avatar|Icon|Image|Img|Logo)$/;

const ICON_SOURCE = /icon|lucide/i;

type Use = "hidden" | "reveal" | "seen";

function isNode(value: unknown): value is Node {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { type?: unknown }).type === "string"
  );
}

function childrenOf(node: Node) {
  return Object.entries(node).flatMap(([key, held]) =>
    key === "parent" ? [] : [held].flat().filter(isNode),
  );
}

function find(node: Node, test: (node: Node) => boolean): boolean {
  return test(node) || childrenOf(node).some((child) => find(child, test));
}

function collect(node: Node, test: (node: Node) => boolean): Node[] {
  return [
    ...(test(node) ? [node] : []),
    ...childrenOf(node).flatMap((child) => collect(child, test)),
  ];
}

function declared(name: string, from: Node) {
  for (let scope = from.parent; scope; scope = scope.parent) {
    const statements =
      scope.type === "BlockStatement" || scope.type === "Program"
        ? statementsOf(scope).map((statement) =>
            statement.type.startsWith("Export")
              ? (statement.declaration ?? statement)
              : statement,
          )
        : [];
    for (const statement of statements) {
      if (
        statement.type === "FunctionDeclaration" &&
        nameOf(statement.id) === name
      ) {
        return statement;
      }
      const found = (statement.declarations ?? []).find(
        ({ id }) => id?.type === "Identifier" && nameOf(id) === name,
      );
      if (found) {
        return found.init ?? undefined;
      }
    }
  }
  return undefined;
}

function handlerOf(
  node: Node | undefined,
  from: Node,
  depth = 0,
): Node | undefined {
  if (!node || depth > 3) {
    return undefined;
  }
  if (node.type === "Identifier") {
    return handlerOf(declared(nameOf(node) ?? "", from), from, depth + 1);
  }
  if (
    node.type === "CallExpression" &&
    lastName(node.callee) === "useCallback"
  ) {
    return handlerOf(node.arguments?.[0], from, depth + 1);
  }
  return FUNCTIONS.has(node.type) ? node : undefined;
}

function stepsOf(handler: Node) {
  return statementsOf(handler).map((statement) =>
    statement.type === "ExpressionStatement" ? statement.expression : statement,
  );
}

function sets(node: Node | undefined, value: boolean) {
  const [argument] = node?.arguments ?? [];
  return node?.type === "CallExpression" &&
    node.callee?.type === "Identifier" &&
    node.arguments?.length === 1 &&
    argument?.type === "Literal" &&
    argument.value === value
    ? node.callee
    : null;
}

function stateOf(setter: Node) {
  const binding = bindingOf(setter);
  const { id, init } = binding?.declarator ?? {};
  const [state, set] = id?.type === "ArrayPattern" ? (id.elements ?? []) : [];
  const scope = binding?.scope.parent;
  if (
    state &&
    set &&
    nameOf(set) === nameOf(setter) &&
    init?.type === "CallExpression" &&
    lastName(init.callee) === "useState" &&
    scope &&
    FUNCTIONS.has(scope.type)
  ) {
    return { state, scope };
  }
  return null;
}

function mentions(node: Node | undefined, name: string) {
  return (
    node !== undefined &&
    find(node, (held) => held.type === "Identifier" && nameOf(held) === name)
  );
}

function alsoOnTap(opening: Node, setter: string) {
  return (opening.attributes ?? []).some((attribute) => {
    const written = expressionOf(attribute);
    return (
      ON_TAP.test(attributeName(attribute) ?? "") &&
      mentions(handlerOf(written, opening) ?? written, setter)
    );
  });
}

function isRead(node: Node, names: Set<Node>) {
  if (node.type !== "Identifier") return false;
  const pattern = bindingOf(node)?.declarator?.id;
  const id = pattern?.type === "ArrayPattern" ? pattern.elements?.[0] : pattern;
  if (!id || !names.has(id) || nameOf(node) !== nameOf(id)) return false;
  const holder = node.parent;
  return (
    holder?.type !== "ArrayPattern" &&
    !(
      holder?.type === "MemberExpression" &&
      holder.property === node &&
      !holder.computed
    ) &&
    !(
      holder?.type === "Property" &&
      holder.key === node &&
      holder.value !== node &&
      !holder.computed
    ) &&
    !(holder?.type === "VariableDeclarator" && holder.id === node) &&
    !(
      holder !== undefined &&
      FUNCTIONS.has(holder.type) &&
      (holder.params ?? []).includes(node)
    )
  );
}

function isJsx(node: Node) {
  return CHILD.has(node.type);
}

function namesOf(state: Node, scope: Node) {
  const names = new Set([state]);
  const declarators = collect(
    scope,
    (node) =>
      node.type === "VariableDeclarator" &&
      node.id?.type === "Identifier" &&
      isNode(node.init) &&
      !find(node.init, isJsx),
  );
  let grown = true;
  while (grown) {
    grown = false;
    for (const { id, init } of declarators) {
      if (
        id &&
        !names.has(id) &&
        init &&
        find(init, (held) => isRead(held, names))
      ) {
        names.add(id);
        grown = true;
      }
    }
  }
  return names;
}

function componentOf(node: Node | undefined, depth = 0): Node | undefined {
  if (!node || depth > 3) {
    return undefined;
  }
  if (FUNCTIONS.has(node.type)) {
    return node;
  }
  return node.type === "CallExpression" &&
    COMPONENT_WRAPPERS.has(lastName(node.callee) ?? "")
    ? componentOf(node.arguments?.[0], depth + 1)
    : undefined;
}

function definitionOf(opening: Node) {
  const element = elementOf(opening);
  const name = element?.type === "JSXIdentifier" ? nameOf(element) : null;
  return name && hostTag(opening) === null
    ? componentOf(declared(name, opening))
    : undefined;
}

function isDecorative(opening: Node) {
  const element = elementOf(opening);
  const root = rootOf(element);
  return (
    DECORATIVE.test(elementName(element)) ||
    (programOf(opening).body ?? []).some(
      (statement) =>
        statement.type === "ImportDeclaration" &&
        ICON_SOURCE.test(sourceOf(statement) ?? "") &&
        localsOf(statement).includes(root ?? ""),
    )
  );
}

function isOpaque(opening: Node) {
  return hostTag(opening) === null && !isDecorative(opening);
}

function isControl(opening: Node) {
  const tag = hostTag(opening);
  const component = elementName(elementOf(opening));
  return (
    ((tag === "video" || tag === "audio") &&
      isOn(attributeOf(opening, "controls"))) ||
    (tag === null
      ? CONTROL_NAMES.test(component) && !component.includes("Icon")
      : CONTROLS.has(tag)) ||
    (opening.attributes ?? []).some((attribute) => {
      const name = attributeName(attribute) ?? "";
      return (
        ACTIVE.test(name) ||
        (tag === null && /^on[A-Z]/.test(name) && !PASSIVE.test(name)) ||
        (name === "role" && ROLES.has(textOf(attribute) ?? ""))
      );
    })
  );
}

function mayHoldControl(
  opening: Node,
  hovered: Node,
  mounted: boolean,
  read: Set<Node>,
): boolean {
  if (isControl(opening)) {
    return true;
  }
  const definition = definitionOf(opening);
  if (!definition) {
    return mounted && isOpaque(opening);
  }
  if (read.has(definition)) {
    return false;
  }
  read.add(definition);
  return holdsControl(definition, hovered, false, read);
}

function holdsControl(
  node: Node,
  hovered: Node,
  mounted: boolean,
  read = new Set<Node>(),
): boolean {
  return find(node, (held) => {
    if (held.type === "JSXOpeningElement") {
      return held !== hovered && mayHoldControl(held, hovered, mounted, read);
    }
    const value =
      held.type === "Identifier"
        ? declared(nameOf(held) ?? "", held)
        : undefined;
    if (!value || read.has(value)) {
      return false;
    }
    read.add(value);
    return holdsControl(value, hovered, mounted, read);
  });
}

function handedOver(attribute: Node, hovered: Node) {
  const opening = attribute.parent;
  if (!opening || STYLING.test(attributeName(attribute) ?? "")) {
    return false;
  }
  const definition = definitionOf(opening);
  return definition
    ? holdsControl(definition, hovered, false)
    : isOpaque(opening);
}

function decides(holder: Node, node: Node) {
  return (
    (((holder.type === "ConditionalExpression" ||
      holder.type === "IfStatement") &&
      holder.test === node) ||
      (holder.type === "LogicalExpression" && holder.left === node)) &&
    find(holder, isJsx)
  );
}

function placeOf(read: Node, scope: Node) {
  let node = read;
  for (
    let holder = read.parent;
    holder && node !== scope;
    holder = holder.parent
  ) {
    if (
      holder.type === "JSXAttribute" ||
      (holder.type === "VariableDeclarator" && holder.init === node) ||
      (holder.type === "JSXExpressionContainer" &&
        CHILD.has(holder.parent?.type ?? "")) ||
      decides(holder, node)
    ) {
      return holder;
    }
    node = holder;
  }
  return undefined;
}

function useOf(read: Node, scope: Node, hovered: Node): Use {
  const place = placeOf(read, scope);
  const name = attributeName(place) ?? "";
  const shown =
    place?.type === "JSXAttribute"
      ? place.parent?.parent
      : place?.type === "JSXExpressionContainer"
        ? place.expression
        : place;
  if (!shown || place?.type === "VariableDeclarator" || UNSEEN.test(name)) {
    return "hidden";
  }
  if (place?.type !== "JSXAttribute") {
    return holdsControl(shown, hovered, true) ? "reveal" : "seen";
  }
  return handedOver(place, hovered) || holdsControl(shown, hovered, false)
    ? "reveal"
    : "seen";
}

function pairedSetter(enter: Node, leave: Node) {
  return stepsOf(enter)
    .map((step) => sets(step, true))
    .find(
      (setter) =>
        setter &&
        find(leave, (held) => {
          const other = sets(held, false);
          return (
            !!other &&
            nameOf(other) === nameOf(setter) &&
            bindingOf(other)?.declarator === bindingOf(setter)?.declarator
          );
        }),
    );
}

function onlyDecorates(state: Node, scope: Node, hovered: Node) {
  const names = namesOf(state, scope);
  const uses = new Set(
    collect(scope, (held) => isRead(held, names)).map((read) =>
      useOf(read, scope, hovered),
    ),
  );
  return uses.has("seen") && !uses.has("reveal");
}

export const noStickyHover = ratcheted({}, ({ report, source }): Visitor => {
  let touchAware: boolean | undefined;
  return {
    JSXOpeningElement(node: Node) {
      const entering = ENTERS.map((name) => attributeOf(node, name)).find(
        Boolean,
      );
      const leaving = LEAVES.map((name) => attributeOf(node, name)).find(
        Boolean,
      );
      const enter = handlerOf(expressionOf(entering), node);
      const leave = handlerOf(expressionOf(leaving), node);
      if (
        !entering ||
        !leaving ||
        hasSpreadAfter(entering) ||
        hasSpreadAfter(leaving) ||
        !enter ||
        !leave ||
        stepsOf(enter).some((step) => !PLAIN.has(step?.type ?? "")) ||
        GUARDED.test(source.getText(enter))
      ) {
        return;
      }
      const paired = pairedSetter(enter, leave);
      const setter = nameOf(paired ?? undefined);
      const state = paired ? stateOf(paired) : null;
      const name = nameOf(state?.state);
      if (!setter || !state || !name || alsoOnTap(node, setter)) {
        return;
      }
      touchAware ??= TOUCH_AWARE.test(source.getText());
      if (touchAware || !onlyDecorates(state.state, state.scope, node)) {
        return;
      }
      report({
        message: `${attributeName(entering)} also fires on a tap, and ${attributeName(leaving)} waits for a tap somewhere else, so ${name} stays true after a tap on a touch screen. Use onPointerEnter and onPointerLeave, and call ${setter}(true) only when event.pointerType !== "touch".`,
        node: entering,
      });
    },
  };
});
