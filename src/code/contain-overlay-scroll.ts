import {
  cookedOf,
  stringOf,
  isSpread,
  elementName,
  elementOf,
  lastName,
  nameOf,
  type Node,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { objectOf } from "../lib/bindings.ts";
import { classConstant } from "../lib/class-bindings.ts";
import {
  CLASS_FUNCTIONS,
  type ClassString,
  classAttribute,
  constantsOf,
  tokenFix,
  tokensOf,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  describe,
  expressionOf,
  hasSpread,
  holders,
  isHost,
  keyOf,
  MOTION,
  styleSets,
  tagOf,
} from "../lib/elements.ts";
import { isFrom, sourceOf } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

type Chains = "always" | "modeless" | "never" | "unlessModal";

interface Part {
  base: boolean;
  chains: Chains;
  root: string;
}

interface Imported {
  imported: string;
  source: string;
}

interface Token {
  string: ClassString;
  token: string;
}

interface Written {
  all: string[];
  certain: Token[];
}

const SCROLLS = /^overflow(?:-y)?-(?:auto|scroll)$/;

const MODAL_NAME = /Dialog|Modal|Drawer|Sheet/;

const RADIX = /^@radix-ui\/react-([a-z-]+)$/;

const OVERSCROLL_STYLES = new Set([
  "overscrollBehavior",
  "overscrollBehaviorBlock",
  "overscrollBehaviorInline",
  "overscrollBehaviorX",
  "overscrollBehaviorY",
]);

const LOCK_CALL =
  /(?:lock|prevent|disable|freeze).*(?:body|scroll)|(?:body|scroll).*lock/i;

const PASSED = new Set(["class", "className"]);

const BASE_UI = ["@base-ui/react", "@base-ui-components/react"];

const LOCKING = [
  "body-scroll-lock",
  "body-scroll-lock-upgrade",
  "react-focus-on",
  "react-remove-scroll",
  "tua-body-scroll-lock",
];

const PAGE = new Set(["body", "documentElement", "html"]);

const BASE_PARTS: Record<string, [Chains, string[]]> = {
  AlertDialog: ["never", ["Popup", "Viewport"]],
  Autocomplete: ["always", ["List", "Popup"]],
  Combobox: ["always", ["List", "Popup"]],
  ContextMenu: ["always", ["Popup"]],
  Dialog: ["modeless", ["Popup", "Viewport"]],
  Drawer: ["modeless", ["Content", "Popup", "Viewport"]],
  Menu: ["always", ["List", "Popup", "Viewport"]],
  NavigationMenu: ["always", ["Content", "Popup", "Viewport"]],
  Popover: ["always", ["Popup", "Viewport"]],
  PreviewCard: ["always", ["Popup", "Viewport"]],
  Select: ["always", ["List", "Popup"]],
};

const RADIX_PARTS: Record<string, [Chains, string[]]> = {
  AlertDialog: ["never", ["Content"]],
  ContextMenu: ["modeless", ["Content", "SubContent"]],
  Dialog: ["modeless", ["Content"]],
  DropdownMenu: ["modeless", ["Content", "SubContent"]],
  HoverCard: ["always", ["Content"]],
  Menubar: ["always", ["Content", "SubContent"]],
  NavigationMenu: ["always", ["Content", "Viewport"]],
  Popover: ["unlessModal", ["Content"]],
  Select: ["never", ["Content", "Viewport"]],
};

const WRAPPERS: Record<string, Chains> = {
  ContextMenuContent: "modeless",
  ContextMenuSubContent: "modeless",
  DialogContent: "modeless",
  DrawerContent: "modeless",
  DropdownMenuContent: "modeless",
  DropdownMenuSubContent: "modeless",
  HoverCardContent: "always",
  MenubarContent: "always",
  MenubarSubContent: "always",
  NavigationMenuContent: "always",
  NavigationMenuViewport: "always",
  PopoverContent: "unlessModal",
  SheetContent: "modeless",
};

function pascal(name: string) {
  return name.replaceAll(/(?:^|-)([a-z])/g, (_, letter: string) =>
    letter.toUpperCase(),
  );
}

function isLocal(source: string) {
  return /^(?:[./#]|[@~$]\/)/.test(source);
}

function radixRoot(
  imports: Map<string, Imported>,
  from: string,
  component: string,
) {
  for (const [local, { imported, source }] of imports) {
    if (source === from && (imported === "Root" || imported === component)) {
      return local;
    }
  }
  return component;
}

function partOf(
  opening: Node,
  imports: Map<string, Imported>,
  parts: string[],
): Part | null {
  const element = elementOf(opening);
  const name = elementName(element);
  if (parts.includes(name)) {
    return { base: false, chains: "always", root: "" };
  }
  if (element?.type === "JSXMemberExpression") {
    const object = nameOf(element.object) ?? "";
    const { imported = "", source = "" } = imports.get(object) ?? {};
    const base = isFrom(source, BASE_UI);
    const radix = RADIX.exec(source)?.[1];
    const [chains, named = []] =
      (base
        ? BASE_PARTS[imported]
        : RADIX_PARTS[
            radix ? pascal(radix) : source === "radix-ui" ? imported : ""
          ]) ?? [];
    return chains && named.includes(nameOf(element.property) ?? "")
      ? { base, chains, root: `${object}.Root` }
      : null;
  }
  const held = imports.get(name);
  const radix = RADIX.exec(held?.source ?? "")?.[1];
  if (held && radix) {
    const component = pascal(radix);
    const [chains, named = []] = RADIX_PARTS[component] ?? [];
    return chains && named.includes(held.imported.replace(component, ""))
      ? {
          base: false,
          chains,
          root: radixRoot(imports, held.source, component),
        }
      : null;
  }
  const chains = WRAPPERS[name];
  return chains && (!held || isLocal(held.source))
    ? {
        base: false,
        chains,
        root: name.replace(/(?:Sub)?(?:Content|Viewport)$/, ""),
      }
    : null;
}

function modalOf(opening: Node, root: string) {
  const found = holders(opening).find(
    (holder) => elementName(elementOf(holder)) === root,
  );
  const modal = found && attributeOf(found, "modal");
  const held = expressionOf(modal);
  if (found && hasSpread(found)) {
    return "unknown";
  }
  if (!modal) {
    return "default";
  }
  if (held && held.type !== "Literal") {
    return "unknown";
  }
  return held?.value === false ? "off" : String(held?.value ?? true);
}

function chainsIn(part: Part, opening: Node) {
  const modal = modalOf(opening, part.root);
  switch (part.chains) {
    case "always": {
      return true;
    }
    case "never": {
      return false;
    }
    case "unlessModal": {
      return modal === "unknown"
        ? null
        : modal === "default" || modal === "off";
    }
    default: {
      return modal === "off" || (part.base && modal === "trap-focus");
    }
  }
}

function overridesClass(
  node: Node | undefined,
  seen = new Set<Node>(),
): boolean {
  const object = objectOf(node);
  if (!object || seen.has(object)) return false;
  seen.add(object);
  return (
    object.properties?.some((property) => {
      if (property.type === "SpreadElement")
        return overridesClass(property.argument, seen);
      const key = keyOf(property);
      return key === null || PASSED.has(key);
    }) ?? false
  );
}

function readWritten(opening: Node, functions: Set<string>): Written | null {
  const attribute = classAttribute(opening);
  const written: Written = { all: [], certain: [] };
  if (attributeOf(opening, "classList")) {
    return null;
  }
  const attributes = opening.attributes ?? [];
  if (
    attribute &&
    attributes
      .slice(attributes.indexOf(attribute) + 1)
      .some((later) => isSpread(later) && overridesClass(later.argument))
  )
    return null;
  const constants = constantsOf(opening);
  const open = new Set<Node>();
  const take = (string: ClassString, sure: boolean, joined: boolean[]) => {
    const pieces = string.text.split(/\s+/);
    for (const [index, token] of pieces.entries()) {
      const partial =
        (index === 0 && joined[0]) ||
        (index === pieces.length - 1 && joined[1]);
      if (token) {
        written.all.push(token);
      }
      if (token && sure && !partial) {
        written.certain.push({ string, token });
      }
    }
  };
  const read = (
    node: Node | null | undefined,
    sure: boolean,
    locked: boolean,
  ): boolean => {
    switch (node?.type) {
      case undefined: {
        return true;
      }
      case "Literal": {
        const text = stringOf(node);
        if (text !== null) {
          take({ locked, node, text }, sure, [false, false]);
        }
        return true;
      }
      case "TemplateLiteral": {
        const quasis = node.quasis ?? [];
        for (const [index, quasi] of quasis.entries()) {
          take(
            { locked: true, node: quasi, text: cookedOf(quasi) ?? "" },
            sure,
            [index > 0, index < quasis.length - 1],
          );
        }
        return (node.expressions ?? []).every((expression, index) => {
          const before = cookedOf(quasis[index]!) ?? "";
          const after = cookedOf(quasis[index + 1]!) ?? "";
          return read(
            expression,
            sure && !/\S$/.test(before) && !/^\S/.test(after),
            true,
          );
        });
      }
      case "JSXExpressionContainer":
      case "TSAsExpression":
      case "TSNonNullExpression":
      case "TSSatisfiesExpression": {
        return read(node.expression, sure, locked);
      }
      case "CallExpression": {
        return (
          functions.has(nameOf(node.callee) ?? "") &&
          (node.arguments ?? []).every((argument) =>
            read(argument, sure, locked),
          )
        );
      }
      case "ConditionalExpression": {
        return (
          read(node.consequent, false, locked) &&
          read(node.alternate, false, locked)
        );
      }
      case "LogicalExpression": {
        return (
          (node.operator === "&&" || read(node.left, false, locked)) &&
          read(node.right, false, locked)
        );
      }
      case "ArrayExpression": {
        return (node.elements ?? []).every((element) =>
          read(element, sure, locked),
        );
      }
      case "ObjectExpression": {
        return (node.properties ?? []).every((property) => {
          const key = keyOf(property);
          const applied = valueNode(property);
          if (key !== null) {
            take(
              { locked: true, node: property, text: key },
              sure && applied?.type === "Literal" && applied.value === true,
              [false, false],
            );
          }
          return key !== null;
        });
      }
      case "Identifier": {
        const name = nameOf(node) ?? "";
        const constant = classConstant(node, constants);
        if (name === "undefined" || PASSED.has(name)) {
          return true;
        }
        if (!constant || open.has(constant)) {
          return false;
        }
        open.add(constant);
        const complete = read(constant, sure, true);
        open.delete(constant);
        return complete;
      }
      case "MemberExpression": {
        return !node.computed && PASSED.has(lastName(node) ?? "");
      }
      default: {
        return false;
      }
    }
  };
  return read(valueNode(attribute), true, false) ? written : null;
}

function isModal(holder: Node) {
  return (
    tagOf(holder) === "dialog" ||
    MODAL_NAME.test(elementName(elementOf(holder)))
  );
}

function lockedAbove(above: Node[], root: string) {
  const index = root
    ? above.findIndex((holder) => elementName(elementOf(holder)) === root)
    : -1;
  return above.slice(index + 1).some(isModal);
}

function isScroll(token: string) {
  return SCROLLS.test(utilityOf(token));
}

function isOverscroll(token: string) {
  return utilityOf(token).startsWith("overscroll-");
}

function isPageElement(node: Node | undefined) {
  return (
    (node?.type === "MemberExpression" || node?.type === "Identifier") &&
    PAGE.has(lastName(node) ?? "")
  );
}

function locksPage(node: Node, locks: Set<string>) {
  if (node.type === "CallExpression") {
    const name = lastName(node.callee) ?? "";
    return locks.has(name) || LOCK_CALL.test(name);
  }
  const owner = node.object;
  const call =
    node.parent?.type === "CallExpression" && node.parent.callee === node
      ? node.parent
      : null;
  const [first] = call?.arguments ?? [];
  const written = lastName(node) ?? "";
  return (
    owner?.type === "MemberExpression" &&
    isPageElement(owner.object) &&
    ((lastName(owner) === "style" &&
      ((written.startsWith("overflow") &&
        node.parent?.type === "AssignmentExpression" &&
        node.parent.left === node) ||
        (written === "setProperty" &&
          typeof first?.value === "string" &&
          first.value.startsWith("overflow")))) ||
      (lastName(owner) === "classList" &&
        ["add", "toggle", "replace"].includes(written) &&
        (call?.arguments ?? []).some(
          (argument) =>
            typeof argument.value === "string" &&
            tokensOf(argument.value).includes("overflow-hidden"),
        )))
  );
}

export const containOverlayScroll = ratcheted(
  {
    functions: list(CLASS_FUNCTIONS),
    locks: list([]),
    parts: list([]),
  },
  ({ options: { functions, locks, parts }, report }): Visitor => {
    const classFunctions = new Set(functions);
    const lockCalls = new Set(locks);
    const imports = new Map<string, Imported>();
    const pending: (() => void)[] = [];
    let locked = false;

    const scrolls = (holder: Node) => {
      const written = readWritten(holder, classFunctions);
      return (
        !written ||
        written.all.some((token) => isScroll(token) || isOverscroll(token)) ||
        elementName(elementOf(holder)).includes("ScrollArea")
      );
    };

    const warn = (opening: Node, { string, token }: Token, where: string) => {
      pending.push(() =>
        report({
          fix: tokenFix(string, { [token]: `${token} overscroll-contain` }),
          message: `${token} on ${where} lets a scroll past its end carry on into the page behind it. Add overscroll-contain.`,
          node: opening,
        }),
      );
    };

    const check = (node: Node, written: Written, scroll: Token) => {
      const above = holders(node);
      const own = partOf(node, imports, parts);
      if (own) {
        if (chainsIn(own, node) === true && !lockedAbove(above, own.root)) {
          warn(node, scroll, describe(node));
        }
        return;
      }
      const index = above.findIndex((holder) => partOf(holder, imports, parts));
      const holder = above[index];
      const part = holder && partOf(holder, imports, parts);
      if (holder && part) {
        if (
          chainsIn(part, holder) === true &&
          !lockedAbove(above, part.root) &&
          !above.slice(0, index + 1).some(scrolls)
        ) {
          warn(node, scroll, `this ${describe(node)} in ${describe(holder)}`);
        }
        return;
      }
      const fixed = written.certain.some(
        ({ token }) =>
          variantsOf(token).length === 0 && utilityOf(token) === "fixed",
      );
      const dialog = tagOf(node) === "dialog";
      if (
        isHost(node, MOTION) &&
        !lockedAbove(above, "") &&
        (dialog || fixed)
      ) {
        warn(
          node,
          scroll,
          dialog ? describe(node) : `this fixed ${describe(node)}`,
        );
      }
    };

    return {
      CallExpression(node: Node) {
        locked ||= locksPage(node, lockCalls);
      },
      JSXOpeningElement(node: Node) {
        if (elementName(elementOf(node)).endsWith("RemoveScroll")) {
          locked = true;
        }
        const written = readWritten(node, classFunctions);
        const scroll = written?.certain.find(
          ({ token }) => variantsOf(token).length === 0 && isScroll(token),
        );
        if (
          written &&
          scroll &&
          !written.all.some(isOverscroll) &&
          !styleSets(node, OVERSCROLL_STYLES)
        ) {
          check(node, written, scroll);
        }
      },
      MemberExpression(node: Node) {
        locked ||= locksPage(node, lockCalls);
      },
      Program(program: Node) {
        for (const statement of program.body ?? []) {
          const source = sourceOf(statement) ?? "";
          if (statement.type !== "ImportDeclaration") {
            continue;
          }
          locked ||= isFrom(source, LOCKING);
          for (const specifier of statement.specifiers ?? []) {
            imports.set(nameOf(specifier.local) ?? "", {
              imported:
                specifier.type === "ImportSpecifier"
                  ? (nameOf(specifier.imported) ?? "")
                  : "*",
              source,
            });
          }
        }
      },
      "Program:exit"() {
        if (!locked) {
          for (const warning of pending) {
            warning();
          }
        }
      },
    };
  },
);
