import { join } from "node:path";

import {
  type Fixer,
  nameOf,
  type Node,
  statementsOf,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import {
  classSites,
  tokenFix,
  tokensOf,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import { mayExit } from "../lib/branch-exit.ts";
import { walk } from "../lib/css.ts";
import { bindingOf } from "../lib/bindings.ts";
import { keyOf } from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { markupRule } from "../lib/template.ts";
import { tailwindMajor } from "../lib/tailwind.ts";
import { themed } from "../lib/theme.ts";

const METHODS = new Set(["scroll", "scrollBy", "scrollIntoView", "scrollTo"]);

const SIGNAL = /matchMedia|reduc|motion/i;

const NAME = /[\w$]+/g;

const WRAPPERS = new Set(["TSAsExpression", "TSSatisfiesExpression"]);

const REDUCED_QUERY =
  /@media\b[^{}]*\(\s*prefers-reduced-motion\s*(?::\s*reduce\s*)?\)/i;

const MOTION_VARIANTS = new Set(["motion-reduce", "motion-safe"]);

const QUERY = "(prefers-reduced-motion: reduce)";

function resetsScroll(css: string) {
  return walk(css).declarations.some(
    ({ property, value, context }) =>
      property.toLowerCase() === "scroll-behavior" &&
      /^(?:auto|initial|unset|revert|revert-layer)$/i.test(value) &&
      context.some(
        (rule) =>
          REDUCED_QUERY.test(rule) &&
          !/\bnot\s+(?:\w+\s+and\s+)?\(\s*prefers-reduced-motion/i.test(rule),
      ),
  );
}

const resetIn = themed(
  (sheets) => sheets.length === 0 || sheets.some(resetsScroll),
);

function smoothIn(call: Node) {
  const [options] = call.arguments ?? [];
  const properties =
    options?.type === "ObjectExpression" ? (options.properties ?? []) : [];
  const index = properties.findLastIndex(
    (property) => keyOf(property) === "behavior",
  );
  const written = valueNode(properties[index]);
  const literal = WRAPPERS.has(written?.type ?? "")
    ? written?.expression
    : written;
  return index !== -1 &&
    properties
      .slice(index + 1)
      .every((property) => property.type === "Property") &&
    literal?.type === "Literal" &&
    literal.value === "smooth"
    ? { exact: literal === written, literal }
    : undefined;
}

function isGuarded(call: Node, mentions: (test: Node | undefined) => boolean) {
  for (
    let child = call, holder = call.parent;
    holder;
    child = holder, holder = holder.parent
  ) {
    const guarded =
      ((holder.type === "IfStatement" ||
        holder.type === "ConditionalExpression") &&
        child !== holder.test &&
        mentions(holder.test)) ||
      (holder.type === "LogicalExpression" &&
        child === holder.right &&
        mentions(holder.left)) ||
      ((holder.type === "BlockStatement" || holder.type === "Program") &&
        statementsOf(holder)
          .slice(0, statementsOf(holder).indexOf(child))
          .some(
            (statement) =>
              statement.type === "IfStatement" &&
              mentions(statement.test) &&
              mayExit(statement),
          ));
    if (guarded) {
      return true;
    }
  }
  return false;
}

function browserScroll(call: Node, text: (node: Node) => string) {
  const receiver = call.callee?.object;
  if (!receiver) return false;
  if (receiver.type === "Identifier") {
    const binding = bindingOf(receiver);
    if (!binding)
      return (
        nameOf(receiver) === "window" &&
        nameOf(call.callee?.property) !== "scrollIntoView"
      );
    const declared =
      binding.index === undefined
        ? binding.declarator?.id
        : binding.scope.params?.[binding.index];
    const annotation = declared?.typeAnnotation;
    return (
      binding.role === "whole" &&
      !!annotation &&
      /^:\s*(?:Element|HTML\w*Element|SVG\w*Element)(?:\s*\|\s*null)?$/.test(
        text(annotation),
      )
    );
  }
  if (
    receiver.type === "MemberExpression" &&
    nameOf(receiver.property) === "current" &&
    receiver.object?.type === "Identifier"
  ) {
    const init = bindingOf(receiver.object)?.init;
    return (
      init?.type === "CallExpression" &&
      /^(?:React\.)?useRef<\s*(?:Element|HTML\w*Element|SVG\w*Element)(?:\s*\|\s*null)?\s*>/.test(
        text(init),
      )
    );
  }
  return false;
}

function instantFix(literal: Node) {
  const [start, end] = literal.range ?? [];
  const quote = literal.raw?.startsWith("'") ? "'" : '"';
  const quoted = (text: string) => `${quote}${text}${quote}`;
  return start === undefined || end === undefined
    ? undefined
    : (fixer: Fixer) =>
        fixer.replaceTextRange(
          [start, end],
          `matchMedia(${quoted(QUERY)}).matches ? ${quoted("instant")} : ${quoted("smooth")}`,
        );
}

export const reducedMotionScroll = markupRule(
  { functions: list(), theme: list() },
  ({
    file,
    isTest,
    options: { functions, theme },
    project,
    report,
    source,
  }): Visitor => {
    if (isTest) {
      return {};
    }
    const calls: Node[] = [];
    const signals = new Set<string>();
    const mentions = (test: Node | undefined) => {
      const text = test ? source.getText(test) : "";
      return (
        SIGNAL.test(text) ||
        (text.match(NAME) ?? []).some((name) => signals.has(name))
      );
    };
    let tailwind: boolean | undefined;
    let reset: boolean | undefined;
    const sites = classSites(functions, (strings, { tokens }) => {
      const turnedOff = tokens.some(
        (token) =>
          utilityOf(token) === "scroll-auto" &&
          variantsOf(token).includes("motion-reduce"),
      );
      for (const string of strings) {
        for (const token of tokensOf(string.text)) {
          if (
            turnedOff ||
            utilityOf(token) !== "scroll-smooth" ||
            variantsOf(token).some((variant) => MOTION_VARIANTS.has(variant)) ||
            !(tailwind ??=
              tailwindMajor(join(project.root, file)) !== undefined) ||
            (reset ??= resetIn(project, theme, 0, file))
          ) {
            continue;
          }
          report({
            fix: tokenFix(string, { [token]: `motion-safe:${token}` }),
            message: `${token} animates every jump to an anchor even when the system asks for reduced motion. Write motion-safe:${token}.`,
            node: string.node,
          });
        }
      }
    });
    return {
      ...sites,
      CallExpression(node: Node) {
        sites["CallExpression"]?.(node);
        const callee = node.callee;
        if (
          callee?.type === "MemberExpression" &&
          !callee.computed &&
          METHODS.has(nameOf(callee.property) ?? "")
        ) {
          calls.push(node);
        }
      },
      "Program:exit"() {
        for (const call of calls) {
          const smooth = smoothIn(call);
          if (
            !smooth ||
            isGuarded(call, mentions) ||
            !browserScroll(call, (node) => source.getText(node))
          ) {
            continue;
          }
          const shadowed = bindingOf({
            type: "Identifier",
            name: "matchMedia",
            parent: smooth.literal,
          });
          const query = shadowed ? "globalThis.matchMedia" : "matchMedia";
          report({
            fix:
              smooth.exact && !shadowed
                ? instantFix(smooth.literal)
                : undefined,
            message: `behavior: "smooth" in ${nameOf(call.callee?.property)}() animates the scroll even when the system asks for reduced motion. Write behavior: ${query}("${QUERY}").matches ? "instant" : "smooth".`,
            node: smooth.literal,
          });
        }
      },
      VariableDeclarator(node: Node) {
        if (node.init && node.id && SIGNAL.test(source.getText(node.init))) {
          for (const name of source.getText(node.id).match(NAME) ?? []) {
            signals.add(name);
          }
        }
      },
    };
  },
);
