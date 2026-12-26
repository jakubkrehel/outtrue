import {
  elementName,
  elementOf,
  FUNCTIONS,
  lastName,
  nameOf,
  type Node,
  nodesIn,
  statementsOf,
  type Visitor,
} from "../lib/ast.ts";
import { isShadowed } from "../lib/bindings.ts";
import {
  attributeOf,
  expressionOf,
  hasSpread,
  holders,
  hostTag,
  isMerged,
  isOn,
  tagOf,
  textOf,
} from "../lib/elements.ts";
import { sourceOf } from "../lib/imports.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const STATES = [
  "aria-disabled",
  "disabled",
  "isLoading",
  "isPending",
  "loading",
  "pending",
];

const OWN_ELEMENT = ["as", "asChild", "href", "render", "role"];

const OPENER = new Set(["noopener", "noreferrer"]);

const NOT_A_PAGE = /\/api\/|log-?out|sign-?out/i;

const SOLID_ROUTERS = new Set(["@solidjs/router", "solid-app-router"]);

const ROUTER_SOURCE = /router|^history$/;

const NAVIGATORS = new Set(["navigate", "useLocation", "useNavigate"]);

interface RouterImports {
  routed: boolean;
  solid: boolean;
}

interface Navigation {
  destination: Node;
  link: (target: string) => string;
  opensElsewhere: boolean;
}

function isGlobal(node: Node | undefined, name: string) {
  return (
    node?.type === "Identifier" && nameOf(node) === name && !isShadowed(node)
  );
}

function isLocation(node: Node | undefined) {
  return (
    isGlobal(node, "location") ||
    (node?.type === "MemberExpression" &&
      !node.computed &&
      nameOf(node.property) === "location" &&
      (isGlobal(node.object, "window") || isGlobal(node.object, "document")))
  );
}

function literalText(node: Node | undefined) {
  return node?.type === "Literal" && typeof node.value === "string"
    ? node.value
    : null;
}

function windowOpen(call: Node): Navigation | null {
  const [destination, target, features] = call.arguments ?? [];
  const opened = target === undefined ? "_blank" : literalText(target);
  const settings = features === undefined ? "" : (literalText(features) ?? "*");
  const rel = settings.split(/[\s,]+/).filter(Boolean);
  if (
    !destination ||
    destination.type === "SpreadElement" ||
    opened === null ||
    rel.some((setting) => !OPENER.has(setting.toLowerCase()))
  ) {
    return null;
  }
  const extras = [
    opened === "_self" ? "" : ` target="${opened}"`,
    rel.length > 0 ? ` rel="${rel.join(" ")}"` : "",
  ].join("");
  return {
    destination,
    link: (href) => `<a href=${href}${extras}>`,
    opensElsewhere: opened !== "_self",
  };
}

function navigationOf(
  expression: Node | undefined,
  { routed, solid }: RouterImports,
): Navigation | null {
  if (expression?.type === "AssignmentExpression") {
    const { left, operator, right } = expression;
    const target =
      left?.type === "MemberExpression" &&
      !left.computed &&
      nameOf(left.property) === "href"
        ? left.object
        : left;
    return operator === "=" && right && isLocation(target)
      ? {
          destination: right,
          link: (href) => `<a href=${href}>`,
          opensElsewhere: false,
        }
      : null;
  }
  if (expression?.type !== "CallExpression") {
    return null;
  }
  const { callee } = expression;
  const destination = expression.arguments?.[0];
  const method =
    callee?.type === "MemberExpression" && !callee.computed
      ? nameOf(callee.property)
      : null;
  const owner = method ? (lastName(callee?.object) ?? "") : "";
  if (method === "open" && isGlobal(callee?.object, "window")) {
    return windowOpen(expression);
  }
  if (
    !destination ||
    destination.type === "SpreadElement" ||
    (expression.arguments?.length ?? 0) > 1
  ) {
    return null;
  }
  if (method === "assign" && isLocation(callee?.object)) {
    return {
      destination,
      link: (href) => `<a href=${href}>`,
      opensElsewhere: false,
    };
  }
  if (method === "push" && /router/i.test(owner)) {
    return {
      destination,
      link: (href) => `<Link href=${href}>`,
      opensElsewhere: false,
    };
  }
  const navigates =
    (method === "push" && /history/i.test(owner) && routed) ||
    (method === "navigate" && /router/i.test(owner)) ||
    (callee?.type === "Identifier" && nameOf(callee) === "navigate" && routed);
  return navigates &&
    destination.type !== "ObjectExpression" &&
    destination.type !== "UnaryExpression" &&
    typeof destination.value !== "number"
    ? {
        destination,
        link: (to) => (solid ? `<A href=${to}>` : `<Link to=${to}>`),
        opensElsewhere: false,
      }
    : null;
}

function isProperty(identifier: Node) {
  const { parent } = identifier;
  return (
    (parent?.type === "MemberExpression" &&
      parent.property === identifier &&
      !parent.computed) ||
    (parent?.type === "Property" && parent.key === identifier)
  );
}

function readsLate(destination: Node, handler: Node) {
  const params = new Set(
    (handler.params ?? [])
      .flatMap(nodesIn)
      .flatMap((node) => nameOf(node) ?? []),
  );
  return nodesIn(destination).some(
    (node) =>
      node.type === "CallExpression" ||
      node.type === "NewExpression" ||
      node.type === "TaggedTemplateExpression" ||
      node.type === "AssignmentExpression" ||
      node.type === "UpdateExpression" ||
      (node.type === "UnaryExpression" && node.operator === "delete") ||
      (node.type === "Identifier" && params.has(nameOf(node) ?? "")) ||
      (node.type === "MemberExpression" &&
        !node.computed &&
        nameOf(node.property) === "current") ||
      (!isProperty(node) &&
        ["document", "location", "window"].some((name) =>
          isGlobal(node, name),
        )),
  );
}

function onlyStep(handler: Node) {
  const steps = statementsOf(handler)
    .map((statement) => {
      const held =
        statement.type === "ExpressionStatement" ||
        statement.type === "ReturnStatement"
          ? (statement.expression ?? statement.argument)
          : statement;
      return held?.type === "UnaryExpression" && held.operator === "void"
        ? held.argument
        : held;
    })
    .filter((step) => {
      const callee = step?.type === "CallExpression" ? step.callee : undefined;
      const name =
        callee?.type === "MemberExpression" ? nameOf(callee.property) : null;
      return name !== "preventDefault" && name !== "stopPropagation";
    });
  return steps.length === 1 ? steps[0] : undefined;
}

function isPlainButton(node: Node) {
  const type = attributeOf(node, "type");
  return (
    !hasSpread(node) &&
    (type
      ? textOf(type) === "button"
      : !attributeOf(node, "form") && !holders(node).some(isForm)) &&
    !STATES.some((name) => isOn(attributeOf(node, name))) &&
    !OWN_ELEMENT.some((name) => attributeOf(node, name))
  );
}

function isForm(opening: Node) {
  return tagOf(opening) === "form";
}

export const linkForNavigation = ratcheted(
  { components: list(["Button"]) },
  ({ options: { components }, report, source }): Visitor => {
    const imported: RouterImports = { routed: false, solid: false };
    return {
      ImportDeclaration(node: Node) {
        const from = sourceOf(node) ?? "";
        imported.solid ||= SOLID_ROUTERS.has(from);
        imported.routed ||=
          ROUTER_SOURCE.test(from) ||
          (node.specifiers ?? []).some((specifier) =>
            NAVIGATORS.has(nameOf(specifier.imported) ?? ""),
          );
      },
      JSXOpeningElement(node: Node) {
        const name = elementName(elementOf(node));
        const handler = expressionOf(attributeOf(node, "onClick"));
        if (
          (hostTag(node) !== "button" && !components.includes(name)) ||
          !handler ||
          !FUNCTIONS.has(handler.type) ||
          ("async" in handler && handler.async === true) ||
          !isPlainButton(node) ||
          isMerged(node)
        ) {
          return;
        }
        const step = onlyStep(handler);
        const navigation = navigationOf(step, imported);
        if (
          !step ||
          !navigation ||
          readsLate(navigation.destination, handler)
        ) {
          return;
        }
        const { destination, link, opensElsewhere } = navigation;
        const written = source
          .getText(destination)
          .replaceAll(/\s*\n\s*/g, " ");
        if (NOT_A_PAGE.test(written)) {
          return;
        }
        const href =
          destination.type === "Literal" &&
          typeof destination.value === "string"
            ? written
            : `{${written}}`;
        const call = source.getText(step).replaceAll(/\s*\n\s*/g, " ");
        const verb = step.type === "AssignmentExpression" ? "sets" : "calls";
        const loss = opensElsewhere
          ? "the reader can't copy its address or choose where it opens, as they can with a link"
          : "it can't be opened in a new tab with Cmd-click or middle-click";
        report({
          message: `This <${name}> only ${verb} ${call}, so ${loss}. Render it as a link, ${link(href)}, styled as the button.`,
          node,
        });
      },
    };
  },
);
