import { nameOf, type Node, type Visitor } from "../lib/ast.ts";
import { bindingOf } from "../lib/bindings.ts";
import { ratcheted } from "../lib/ratchet.ts";

const STYLES: Record<string, string> = {
  toLocaleDateString: '{ dateStyle: "medium" }',
  toLocaleString: '{ dateStyle: "medium", timeStyle: "short" }',
  toLocaleTimeString: '{ timeStyle: "short" }',
};

const FORMATS = new Set([
  "DateTimeFormat",
  "DisplayNames",
  "ListFormat",
  "NumberFormat",
  "PluralRules",
  "RelativeTimeFormat",
]);

const EQUALITY = new Set(["===", "!==", "==", "!="]);

function callOf(node: Node | undefined) {
  return node?.type === "ChainExpression" ? node.expression : node;
}

function globalName(node: Node | undefined, name: string) {
  return (
    node?.type === "Identifier" && nameOf(node) === name && !bindingOf(node)
  );
}

function unsetLocale(locale: Node | undefined) {
  if (locale === undefined) {
    return "";
  }
  if (globalName(locale, "undefined")) {
    return "undefined";
  }
  if (locale.type === "ArrayExpression" && locale.elements?.length === 0) {
    return "[]";
  }
  return locale.type === "Literal" && locale.value === "default"
    ? '"default"'
    : null;
}

function writtenCall(node: Node | undefined) {
  const call = callOf(node);
  const { callee } = call ?? {};
  const method = nameOf(callee?.property) ?? "";
  const unset = unsetLocale(call?.arguments?.[0]);
  if (
    call?.type !== "CallExpression" ||
    callee?.type !== "MemberExpression" ||
    callee.computed ||
    !Object.hasOwn(STYLES, method) ||
    unset === null ||
    (unset === "" &&
      method === "toLocaleString" &&
      !(
        callee.object?.type === "NewExpression" &&
        globalName(callee.object.callee, "Date")
      ))
  ) {
    return null;
  }
  return { method, unset };
}

function compared(node: Node) {
  const held = node.parent?.type === "ChainExpression" ? node.parent : node;
  const { parent } = held;
  const other = writtenCall(
    parent?.left === held ? parent.right : parent?.left,
  );
  const own = writtenCall(node);
  return (
    parent?.type === "BinaryExpression" &&
    EQUALITY.has(parent.operator ?? "") &&
    other?.method === own?.method &&
    other?.unset === own?.unset
  );
}

function logged(node: Node) {
  for (let held = node.parent; held; held = held.parent) {
    if (
      held.type === "CallExpression" &&
      nameOf(held.callee?.object) === "console"
    ) {
      return true;
    }
  }
  return false;
}

function formatOf(node: Node) {
  const { callee } = node;
  const format = nameOf(callee?.property) ?? "";
  return callee?.type === "MemberExpression" &&
    !callee.computed &&
    globalName(callee.object, "Intl") &&
    FORMATS.has(format)
    ? format
    : null;
}

function readsRuntime(node: Node) {
  const { parent } = node;
  return (
    parent?.type === "ExpressionStatement" ||
    (parent?.type === "MemberExpression" &&
      parent.object === node &&
      nameOf(parent.property) === "resolvedOptions")
  );
}

function message(
  written: string,
  {
    options = "",
    rest,
    unset,
  }: { options?: string; rest: string; unset: string },
) {
  const reason = `${written}(${unset}${rest}) formats in the locale of whatever runs it, so the server and the browser can print different text.`;
  const example = `such as ${written}(locale${rest}${options})`;
  return unset
    ? `${reason} Replace ${unset} with the locale the page renders in, ${example}, or with a fixed tag such as "en-US" in an app with one language.`
    : `${reason} Pass the locale the page renders in${options ? " and the options" : ""}, ${example}, or a fixed tag such as "en-US" in an app with one language.`;
}

export const explicitLocale = ratcheted({}, ({ report }): Visitor => {
  const constructed = (node: Node) => {
    const format = formatOf(node);
    const [locale, ...rest] = node.arguments ?? [];
    const unset = unsetLocale(locale);
    if (!format || unset === null || readsRuntime(node) || logged(node)) {
      return;
    }
    const written = `${node.type === "NewExpression" ? "new " : ""}Intl.${format}`;
    report({
      message: message(written, { rest: rest.length > 0 ? ", …" : "", unset }),
      node,
    });
  };
  return {
    CallExpression(node: Node) {
      const call = writtenCall(node);
      if (!call) {
        constructed(node);
        return;
      }
      if (logged(node) || compared(node)) {
        return;
      }
      const { method, unset } = call;
      report({
        message: message(method, {
          rest: (node.arguments?.length ?? 0) > 1 ? ", …" : "",
          unset,
          ...(!unset && { options: `, ${STYLES[method]}` }),
        }),
        node,
      });
    },
    NewExpression: constructed,
  };
});
