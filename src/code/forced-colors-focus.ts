import { join } from "node:path";

import { type Node, type Report, valueNode, type Visitor } from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  classSites,
  classStrings,
  constantsOf,
  tokenFix,
  tokensOf,
  utilityOf,
  variantOf,
  variantsOf,
} from "../lib/classes.ts";
import { keyOf } from "../lib/elements.ts";
import { focusAround, focusSheets, SETTING_VARIANT } from "../lib/focus.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindMajor } from "../lib/tailwind.ts";

const FOCUS =
  /^(?:focus|focus-visible|data-focus|data-focused|data-focus-visible|data-\[(?:focus|focused|focus-visible)(?:=true)?\])$/;

const DRAWS_NOTHING =
  /^(?:outline-(?:none|hidden|0|offset-.+)|ring-(?:0|inset|transparent)|ring-offset-(?:0|transparent)|inset-ring-0|shadow-(?:none|transparent)|border-(?:0|none|hidden|transparent)|z-.+|transition(?:-.+)?|duration-.+|ease-.+|delay-.+|will-change-.+|cursor-.+|relative|isolate|\[outline:none\])$/;

const OUTLINE =
  /^outline(?:-[1-9]\d*|-\[(?:length:)?\d[^\]]*\]|-(?:solid|dashed|dotted|double))?$/;

const OUTLINE_WIDTH =
  /^outline(?:-[1-9]\d*|-\[(?:length:)?(?:[1-9]|0?\.\d)[^\]]*\])?$/;

const SETS_OUTLINE_STYLE =
  /^(?:outline-(?:solid|dashed|dotted|double)|\[outline(?:-style)?:.+\])$/;

const WIDTHS: Record<string, RegExp> = {
  border:
    /^border(?:-[xytrblse])?(?:-[1-9]\d*|-\[(?:length:)?\d[^\]]*\])?$|^border-(?:solid|dashed|dotted|double)$/,
  "inset-ring": /^inset-ring(?:-[1-9]\d*|-\[(?:length:)?\d[^\]]*\])?$/,
  ring: /^ring(?:-[1-9]\d*|-\[(?:length:)?\d[^\]]*\])?$/,
};

const EDGE = /^(border|inset-ring|ring)(?:-|$)/;

const KEPT_SIZES =
  /^(?:decoration-(?:\d+|solid|double|dotted|dashed|wavy|auto|from-font|\[(?:length:)?\d[^\]]*\])|stroke-(?:\d+|\[(?:length:)?\d[^\]]*\])|text-(?:xs|sm|base|lg|\d*xl|left|center|right|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip|\[(?:length:)?\d[^\]]*\]))$/;

const ERASED =
  /^(?:(?:shadow|inset-shadow|text-shadow)(?:-|$)|(?:bg|from|via|to|fill|stroke|caret|accent|placeholder|decoration|text)-|\[(?:box-shadow|text-shadow|background|background-color|color|border(?:-[a-z]+)?-color):)/;

function effectOf(token: string, drawn: Set<string>) {
  const utility = utilityOf(token);
  if (DRAWS_NOTHING.test(utility)) {
    return "none";
  }
  if (/^outline(?:-|$)/.test(utility)) {
    return OUTLINE.test(utility) ? "kept" : "none";
  }
  const edge = EDGE.exec(utility)?.[1];
  if (edge === "border" && WIDTHS["border"]?.test(utility)) {
    return "kept";
  }
  if (edge) {
    return WIDTHS[edge]?.test(utility) || drawn.has(edge) ? "erased" : "none";
  }
  return ERASED.test(utility) &&
    !KEPT_SIZES.test(utility) &&
    !/^bg-(?:\[url|\[image:|\(image:)/.test(utility)
    ? "erased"
    : "kept";
}

function isFocused(token: string) {
  return variantsOf(token).some((variant) => FOCUS.test(variant));
}

function deadWidthOf(tokens: string[]) {
  return tokens.some(
    (each) => isRemoval(each) && utilityOf(each) === "outline-none",
  ) && !tokens.some((each) => SETS_OUTLINE_STYLE.test(utilityOf(each)))
    ? tokens.find(
        (each) => isFocused(each) && OUTLINE_WIDTH.test(utilityOf(each)),
      )
    : undefined;
}

function erasedOf(tokens: string[], dead: string | undefined) {
  const drawn = new Set(
    Object.keys(WIDTHS).filter((edge) =>
      tokens.some((each) => WIDTHS[edge]?.test(utilityOf(each))),
    ),
  );
  const focused = tokens.filter(isFocused);
  const effects = focused.map((each) =>
    dead && OUTLINE_WIDTH.test(utilityOf(each))
      ? "none"
      : effectOf(each, drawn),
  );
  return effects.includes("kept") || tokens.some(keepsOutline)
    ? undefined
    : focused[effects.indexOf("erased")];
}

function keepsOutline(token: string) {
  return (
    utilityOf(token) === "outline-hidden" ||
    variantsOf(token).some((variant) => variant.includes("forced-colors"))
  );
}

function variantFor(tokens: string[]) {
  return tokens.some((each) =>
    variantsOf(each).some(
      (variant) => FOCUS.test(variant) && variant.includes("visible"),
    ),
  )
    ? "focus-visible"
    : "focus";
}

function isRemoval(token: string) {
  const utility = utilityOf(token);
  return (
    (utility === "outline-none" || utility === "[outline:none]") &&
    variantsOf(token).every(
      (variant) => FOCUS.test(variant) || SETTING_VARIANT.test(variant),
    )
  );
}

function pathOf(node: Node) {
  const path = new Map<Node, Node>();
  for (
    let child = node, current = node.parent;
    current;
    child = current, current = current.parent
  ) {
    path.set(current, child);
  }
  return path;
}

function isLookup(object: Node) {
  const holder = object.parent;
  return !(
    holder?.type === "CallExpression" ||
    (holder?.type === "Property" && keyOf(holder) === "variants")
  );
}

function heldAsValue(path: Map<Node, Node>, object: Node) {
  const property = path.get(object);
  return property !== undefined && path.get(property) === valueNode(property);
}

function excludes(string: Node, other: Node) {
  const mine = pathOf(string);
  const theirs = pathOf(other);
  let shared = other.parent;
  while (shared && !mine.has(shared)) {
    shared = shared.parent;
  }
  if (string === other || !shared) {
    return false;
  }
  return (
    shared.type === "ConditionalExpression" ||
    (shared.type === "ObjectExpression" &&
      isLookup(shared) &&
      heldAsValue(mine, shared) &&
      heldAsValue(theirs, shared))
  );
}

function hiddenFor(token: string, variant: string) {
  const prefix = variantOf(token);
  const rest = token
    .slice(prefix.length)
    .replace(/outline-none|\[outline:none\]/, "outline-hidden");
  return variantsOf(token).some((each) => FOCUS.test(each))
    ? `${prefix}${rest}`
    : `${prefix}${variant}:${rest}`;
}

export const forcedColorsFocus = ratcheted(
  { functions: list(CLASS_FUNCTIONS), theme: list() },
  ({ file, options: { functions, theme }, project, report }): Visitor => {
    const { root } = project;
    const around = focusAround();
    const sheets = focusSheets(project, file, theme);
    const pending: {
      opening: Node | undefined;
      report: Report;
      tokens: string[];
    }[] = [];
    let call: Node | undefined;
    let modern: boolean | undefined;
    const sites = classSites(functions, (strings, { attribute }) => {
      const found = strings.flatMap((string) =>
        tokensOf(string.text)
          .filter(isRemoval)
          .map((token) => ({ string, token })),
      );
      if (found.length === 0) {
        return;
      }
      modern ??= (tailwindMajor(join(root, file)) ?? 0) >= 4;
      if (!modern) {
        return;
      }
      const site = attribute ? valueNode(attribute) : call;
      const written = site ? classStrings(site, constantsOf(site)) : strings;
      for (const { string, token } of found) {
        const tokens = written
          .filter(({ node }) => !excludes(string.node, node))
          .flatMap(({ text }) => tokensOf(text));
        const dead = deadWidthOf(tokens);
        const erased = erasedOf(tokens, dead);
        if (erased === undefined) {
          continue;
        }
        const hidden = hiddenFor(token, variantFor(tokens));
        pending.push({
          opening: attribute?.parent,
          tokens,
          report: {
            fix: tokens.some((each) => OUTLINE.test(utilityOf(each)))
              ? undefined
              : tokenFix(string, { [token]: hidden }),
            message: dead
              ? `${token} sets the outline style to none, so ${dead} draws nothing, and forced-colors mode drops ${erased} too, so someone using a Windows contrast theme sees no focus ring. Add ${variantOf(dead)}outline-solid.`
              : `${token} also removes the outline in forced-colors mode, which drops ${erased} as well, so someone using a Windows contrast theme sees no focus ring. Write ${hidden} in place of ${token}.`,
            node: string.node,
          },
        });
      }
    });
    return {
      ...sites,
      ...around.visitor,
      CallExpression(node: Node) {
        call = node;
        sites["CallExpression"]?.(node);
      },
      ImportDeclaration(node: Node) {
        sheets.read(node);
      },
      "Program:exit"() {
        for (const { opening, report: found, tokens } of pending) {
          if (!around.drawn(opening, tokens) && !sheets.styles(tokens)) {
            report(found);
          }
        }
      },
    };
  },
);
