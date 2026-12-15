import { join } from "node:path";

import {
  attributeName,
  type Fixer,
  innerRange,
  lastName,
  type Node,
  openingOf,
  statementsOf,
  stringOf,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  classSites,
  tokenFix,
  tokensOf,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import {
  childElements,
  holders,
  keyOf,
  writtenClasses,
} from "../lib/elements.ts";
import { unvaried } from "../lib/flex.ts";
import { sentence } from "../lib/messages.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindMajor } from "../lib/tailwind.ts";

const BARE = /^(?:\d+(?:\.\d+)?|\.\d+)fr$/;

const AUTO_REPEAT = /^auto-(?:fill|fit)$/;

const CLASS_TRACKS = /^grid-cols-\[(.+)\]$/;

const PROPERTY_TRACKS = /^\[grid-template-columns:(.+)\]$/;

const SCROLLS = /^overflow-(?:x-)?(?:auto|scroll)$/;

const WIDE = /^(?:w-max|min-w-(?:max|min|fit|\d.*|\[.+\]))$/;

const ITEM_HELD =
  /^(?:min-w-0|break-all|wrap-anywhere|truncate|line-clamp-\d+|overflow-(?:x-|y-)?(?:hidden|auto|scroll))$/;

const CHILDREN = /^(?:\*|\[&>\*\])$/;

const PLACED =
  /^(?:col-|row-|order-|absolute$|fixed$|hidden$|contents$|grid-flow-)/;

const MOST_COLUMNS = 12;

const MAPS = new Set(["flatMap", "map"]);

const CALLBACKS = new Set(["ArrowFunctionExpression", "FunctionExpression"]);

interface Bare {
  at: number;
  track: string;
}

function tracksOf(value: string, separators: RegExp) {
  const found: [number, number][] = [];
  let depth = 0;
  let start = -1;
  for (let index = 0; index <= value.length; index++) {
    const character = value[index] ?? "";
    if (index === value.length || (depth === 0 && separators.test(character))) {
      if (start !== -1) {
        found.push([start, index]);
        start = -1;
      }
      continue;
    }
    if ("([{".includes(character)) {
      depth++;
    } else if (")]}".includes(character)) {
      depth--;
    }
    if (start === -1) {
      start = index;
    }
  }
  return found;
}

function commaOf(value: string) {
  const first = tracksOf(value, /,/)[0];
  return first && first[1] < value.length ? first[1] : -1;
}

// Hide JavaScript syntax without moving the CSS ranges the fixer edits.
function staticTracks(node: Node, inner: string) {
  const quasis = node.quasis ?? [];
  if (quasis.length < 2) {
    return inner;
  }
  const offset = node.range?.[0];
  const tracks = inner.split("");
  for (let index = 1; index < quasis.length; index++) {
    const start = quasis[index - 1]?.range?.[1];
    const end = quasis[index]?.range?.[0];
    if (start === undefined || end === undefined || offset === undefined) {
      return "";
    }
    tracks.fill("x", start - offset - 1, end - offset - 1);
  }
  return tracks.join("");
}

function scan(
  value: string,
  offset: number,
  separators: RegExp,
): { bare: Bare[]; ones: number | null } {
  const bare: Bare[] = [];
  let ones: number | null = 0;
  for (const [from, to] of tracksOf(value, separators)) {
    const track = value.slice(from, to);
    if (BARE.test(track)) {
      bare.push({ at: offset + from, track });
      ones = track === "1fr" && ones !== null ? ones + 1 : null;
      continue;
    }
    const inner = /^repeat\((.*)\)$/s.exec(track)?.[1];
    const comma = inner === undefined ? -1 : commaOf(inner);
    const count = inner?.slice(0, comma).trim() ?? "";
    if (inner === undefined || comma === -1 || AUTO_REPEAT.test(count)) {
      ones = null;
      continue;
    }
    const nested = scan(
      inner.slice(comma + 1),
      offset + from + "repeat(".length + comma + 1,
      /[\s_]/,
    );
    bare.push(...nested.bare);
    ones =
      ones !== null && nested.ones !== null && /^\d+$/.test(count)
        ? ones + Number(count) * nested.ones
        : null;
  }
  return { bare, ones };
}

function wrapped(value: string, bare: Bare[], space: string) {
  let written = "";
  let last = 0;
  for (const { at, track } of bare) {
    written += `${value.slice(last, at)}minmax(0,${space}${track})`;
    last = at + track.length;
  }
  return written + value.slice(last);
}

function named(bare: Bare[]) {
  const names = [...new Set(bare.map(({ track }) => track))];
  if (bare.length === 1) {
    return `the ${names[0] ?? ""} track grow to fit its content`;
  }
  if (names.length === 1) {
    return `each ${names[0] ?? ""} track grow to fit its content`;
  }
  return `the ${sentence(names)} tracks grow to fit their content`;
}

function itemsOf(nodes: (Node | undefined)[]): Node[] {
  return nodes.flatMap((node): Node[] => {
    switch (node?.type) {
      case "SvelteElement":
      case "VElement":
      case "JSXElement": {
        const opening = openingOf(node);
        return opening ? [opening] : [];
      }
      case "JSXFragment": {
        return itemsOf(node.children ?? []);
      }
      case "ChainExpression":
      case "JSXExpressionContainer":
      case "ParenthesizedExpression": {
        return itemsOf([node.expression]);
      }
      case "ConditionalExpression": {
        return itemsOf([node.consequent, node.alternate]);
      }
      case "LogicalExpression": {
        return itemsOf([node.right]);
      }
      case "CallExpression": {
        const [callback] = node.arguments ?? [];
        return node.callee?.type === "MemberExpression" &&
          MAPS.has(lastName(node.callee) ?? "") &&
          CALLBACKS.has(callback?.type ?? "")
          ? itemsOf(
              statementsOf(callback).map((statement) =>
                statement.type === "ReturnStatement"
                  ? statement.argument
                  : statement,
              ),
            )
          : [];
      }
      default: {
        return [];
      }
    }
  });
}

function growingText(node: Node): boolean {
  switch (node.type) {
    case "VText":
    case "SvelteText":
    case "JSXText":
    case "Literal": {
      return /\S{16}/.test(stringOf(node) ?? "");
    }
    case "VExpressionContainer":
    case "SvelteMustacheTag":
    case "JSXExpressionContainer": {
      return !!node.expression && growingText(node.expression);
    }
    case "Identifier":
    case "MemberExpression": {
      return true;
    }
    case "TemplateLiteral": {
      return !!node.expressions?.length;
    }
    default: {
      return (node.children ?? []).some(growingText);
    }
  }
}

function atRisk(opening: Node, value: string, separators: RegExp) {
  const grid = opening.parent;
  if (!grid) {
    return false;
  }
  const tracks = tracksOf(value, separators)
    .map(([start, end]) => value.slice(start, end))
    .filter((track) => !track.startsWith("["));
  if (
    tracks.every(
      (track) =>
        BARE.test(track) || /^repeat\([^,]+,[\s_]*[\d.]+fr\)$/.test(track),
    )
  ) {
    return itemsOf(grid.children ?? []).some(
      (item) => item.parent && growingText(item.parent),
    );
  }
  if (tracks.some((track) => track.startsWith("repeat("))) {
    return false;
  }
  return (
    childElements(grid)?.some(
      (item, index) =>
        BARE.test(tracks[index % tracks.length] ?? "") && growingText(item),
    ) ?? false
  );
}

function styled(property: Node) {
  const container = property.parent?.parent;
  const attribute = container?.parent;
  return container?.type === "JSXExpressionContainer" &&
    attributeName(attribute) === "style"
    ? attribute?.parent
    : undefined;
}

const OVERFLOW =
  "so a long word or URL pushes the grid past its container. Write";

export const minmaxFrTracks = ratcheted(
  { functions: list(CLASS_FUNCTIONS) },
  ({
    file,
    options: { functions },
    project: { root },
    report,
    source,
  }): Visitor => {
    let major: [number | undefined] | undefined;
    const scrolls = (opening: Node | undefined, own: string[]) =>
      own.some((token) => {
        const utility = utilityOf(token);
        return SCROLLS.test(utility) || WIDE.test(utility);
      }) ||
      (opening !== undefined &&
        holders(opening).some((holder) =>
          (writtenClasses(holder, functions) ?? []).some((token) =>
            SCROLLS.test(utilityOf(token)),
          ),
        ));

    const itemsHeld = (opening: Node, own: string[]) =>
      own.some(
        (token) =>
          utilityOf(token).startsWith("grid-flow-") ||
          (utilityOf(token) === "min-w-0" &&
            variantsOf(token).some((variant) => CHILDREN.test(variant))),
      ) ||
      itemsOf(opening.parent?.children ?? []).some((item) => {
        const classes = writtenClasses(item, functions);
        return (
          !classes ||
          classes.some((token) => PLACED.test(utilityOf(token))) ||
          unvaried(classes).some((utility) => ITEM_HELD.test(utility))
        );
      });

    const rewrite = (token: string, opening: Node) => {
      const utility = utilityOf(token);
      const [, columns] = CLASS_TRACKS.exec(utility) ?? [];
      const [, property] = PROPERTY_TRACKS.exec(utility) ?? [];
      const value = columns ?? property;
      if (value === undefined) {
        return null;
      }
      let separators = /_/;
      if (commaOf(value) !== -1) {
        major ??= [tailwindMajor(join(root, file))];
        if (columns === undefined || major[0] !== 3) {
          return null;
        }
        separators = /[_,]/;
      }
      const { bare, ones } = scan(value, 0, separators);
      if (bare.length === 0 || !atRisk(opening, value, separators)) {
        return null;
      }
      const start = token.lastIndexOf(`${value}]`);
      const whole =
        columns !== undefined && ones !== null && ones <= MOST_COLUMNS
          ? `${token.slice(0, token.lastIndexOf("grid-cols-["))}grid-cols-${ones}${token.slice(start + value.length + 1)}`
          : null;
      return {
        bare,
        written:
          whole ??
          `${token.slice(0, start)}${wrapped(value, bare, "")}${token.slice(start + value.length)}`,
        whole: whole !== null,
      };
    };

    const sites = classSites(functions, (strings, { attribute, tokens }) => {
      if (
        !tokens.some((token) => utilityOf(token).includes("fr")) ||
        !attribute?.parent ||
        !["className", "class", "class:list"].includes(
          attributeName(attribute) ?? "",
        ) ||
        !writtenClasses(attribute.parent, functions) ||
        scrolls(attribute.parent, tokens) ||
        itemsHeld(attribute.parent, tokens)
      ) {
        return;
      }
      for (const string of strings) {
        for (const token of tokensOf(string.text)) {
          const found = rewrite(token, attribute.parent);
          if (!found) {
            continue;
          }
          report({
            fix: tokenFix(string, { [token]: found.written }),
            message: `${token} lets ${named(found.bare)}, ${OVERFLOW} ${found.written}${found.whole ? ", which sizes each track minmax(0,1fr)" : ""}.`,
            node: string.node,
          });
        }
      }
    });

    return {
      ...sites,
      Property(node: Node) {
        const value = valueNode(node);
        if (
          keyOf(node) !== "gridTemplateColumns" ||
          (value?.type !== "Literal" && value?.type !== "TemplateLiteral")
        ) {
          return;
        }
        const raw = source.getText(value);
        const inner = raw.slice(1, -1);
        const tracks = staticTracks(value, inner);
        const { bare } = scan(tracks, 0, /\s/);
        const opening = styled(node);
        const own = opening && writtenClasses(opening, functions);
        if (
          !opening ||
          !own ||
          bare.length === 0 ||
          (value.type === "Literal" && typeof value.value !== "string") ||
          scrolls(opening, own) ||
          itemsHeld(opening, own) ||
          !atRisk(opening, tracks, /\s/)
        ) {
          return;
        }
        const written = `${raw[0] ?? ""}${wrapped(inner, bare, " ")}${raw.at(-1) ?? ""}`;
        const range = value.range;
        const exact =
          value.type === "TemplateLiteral" ||
          (typeof value.value === "string" &&
            innerRange(value, value.value) !== undefined);
        report({
          fix:
            range && exact
              ? (fixer: Fixer) => fixer.replaceTextRange(range, written)
              : undefined,
          message: `gridTemplateColumns: ${raw} lets ${named(bare)}, ${OVERFLOW} ${written}.`,
          node,
        });
      },
    };
  },
  "classes",
);
