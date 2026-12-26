import { join } from "node:path";

import {
  attributeName,
  cookedOf,
  elementOf,
  type Node,
  rootOf,
  unwrapped,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import {
  classSites,
  isSlotAttribute,
  tokensOf,
  utilityOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  expressionOf,
  classesOn,
  keyOf,
  styleKey,
  MOTION,
} from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { sentence } from "../lib/messages.ts";
import { markupRule } from "../lib/template.ts";
import { tailwindMajor } from "../lib/tailwind.ts";

import {
  OWN_PROPERTY,
  boxOf,
  statesOf,
  toggled,
} from "../lib/transition-classes.ts";

const SIZE = /^(?:\d|\[\d|px$|xs$|sm$|base$|md$|lg$|\d?xl$)/;

const SETTING =
  /^(?:sm|md|lg|\d*xl|(?:max|min)-.+|@.+|\[@.+|dark|print|portrait|landscape|ltr|rtl|motion-safe|motion-reduce|contrast-more|contrast-less|forced-colors)$/;

const COLORS = new Map<string, [string, RegExp]>([
  [
    "bg",
    [
      "background-color",
      /^(?:none|fixed|local|scroll|cover|contain|auto|no-repeat|repeat.*|(?:left|right|top|bottom|center|clip|origin|blend|linear|radial|conic|gradient|position|size)(?:-.+)?|\[(?:url|image|length|position|size)[:(].*)$/,
    ],
  ],
  [
    "border",
    [
      "border-color",
      /^(?:[xytrblse]|solid|dashed|dotted|double|hidden|none|collapse|separate|spacing.*)$/,
    ],
  ],
  [
    "decoration",
    [
      "text-decoration-color",
      /^(?:solid|double|dotted|dashed|wavy|auto|from-font|clone|slice)$/,
    ],
  ],
  ["fill", ["fill", /^none$/]],
  ["from", ["--tw-gradient-from", /^$/]],
  [
    "outline",
    ["outline-color", /^(?:none|hidden|solid|dashed|dotted|double|offset-.+)$/],
  ],
  ["stroke", ["stroke", /^none$/]],
  [
    "text",
    [
      "color",
      /^(?:left|center|right|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip|shadow.*|\[length:.*)$/,
    ],
  ],
  ["to", ["--tw-gradient-to", /^$/]],
  ["via", ["--tw-gradient-via", /^$/]],
]);

const STYLE_GROUPS: [RegExp, string][] = [
  [
    /^(?:color|background-color|border(?:-[a-z]+)*-color|outline-color|text-decoration-color|fill|stroke)$/,
    "transition-colors",
  ],
  [/^opacity$/, "transition-opacity"],
  [/^box-shadow$/, "transition-shadow"],
  [/^transform$/, "transition-transform"],
];

const UNANIMATED =
  /^(?:transition|animation|will-change$|display$|position$|overflow|cursor$|pointer-events$|user-select$|z-index$)/;

const NAMED =
  "Name what changes: transition-colors, transition-opacity, transition-transform, or a list such as transition-[opacity,scale].";

const LISTED = /^transition-\[([^\]]+)\]$/;

const ARBITRARY = /^\[(transition(?:-property)?):(.+)\]$/;

interface Value {
  at: number;
  items: string[];
  shorthand: boolean;
}

function itemsOf(value: string) {
  const items: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < value.length; index++) {
    const character = value[index];
    if (character === "(") {
      depth++;
    } else if (character === ")") {
      depth--;
    } else if (character === "," && depth === 0) {
      items.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }
  return [...items, value.slice(start).trim()];
}

function allIn(value: string, shorthand: boolean): Value | null {
  const items = itemsOf(value);
  const at = items.findIndex((item) => {
    const words = item.split(/\s+/);
    return shorthand
      ? words.some((word) => word.toLowerCase() === "all")
      : item.toLowerCase() === "all";
  });
  return at === -1 ? null : { at, items, shorthand };
}

function rewrite({ at, items, shorthand }: Value, properties: string[]) {
  const item = items[at] ?? "";
  const named = properties.map((property) =>
    shorthand
      ? item
          .split(/\s+/)
          .map((word) => (word.toLowerCase() === "all" ? property : word))
          .join(" ")
      : property,
  );
  return [...items.slice(0, at), ...named, ...items.slice(at + 1)];
}

function arbitraryOf(utility: string) {
  const [, property, written = ""] = ARBITRARY.exec(utility) ?? [];
  const value = property
    ? allIn(written.replaceAll("_", " "), property === "transition")
    : null;
  return value && property ? { property, value } : null;
}

function allTransition(utility: string) {
  const [, listed] = LISTED.exec(utility) ?? [];
  return utility === "transition-all" ||
    (listed?.split(",").some((item) => item.trim() === "all") ?? false)
    ? true
    : arbitraryOf(utility);
}

function changeOf(
  utility: string,
  major: number | undefined,
): [string, string[]] | undefined {
  if (/^(?:scale|rotate|translate|skew)(?:-|$)/.test(utility)) {
    const own = OWN_PROPERTY.find(([pattern]) => pattern.test(utility));
    if (!own || (major ?? 4) < 4) {
      return ["transition-transform", ["transform"]];
    }
    return [
      "transition-transform",
      major === undefined ? ["transform", own[1]] : [own[1]],
    ];
  }
  if (utility.startsWith("opacity-")) {
    return ["transition-opacity", ["opacity"]];
  }
  if (/^(?:shadow|inset-shadow|ring|inset-ring)(?:-|$)/.test(utility)) {
    return ["transition-shadow", ["box-shadow"]];
  }
  if (
    /^(?:blur|brightness|contrast|drop-shadow|grayscale|hue-rotate|invert|saturate|sepia)(?:-|$)/.test(
      utility,
    )
  ) {
    return ["transition-[filter]", ["filter"]];
  }
  if (utility.startsWith("backdrop-")) {
    return ["transition-[backdrop-filter]", ["backdrop-filter"]];
  }
  const [, root = "", written = ""] = /^([a-z]+)-(.+)$/.exec(utility) ?? [];
  const [property, other] = COLORS.get(root) ?? [];
  const value =
    root === "border" ? written.replace(/^[xytrblse]-/, "") : written;
  return property && other && !SIZE.test(value) && !other.test(value)
    ? ["transition-colors", [property]]
    : undefined;
}

function changesOf(tokens: string[], flipped: Set<string>, box: string) {
  const own = tokens.filter((token) => boxOf(token) === box);
  const state = own.filter(
    (token) =>
      flipped.has(token) ||
      statesOf(token).some((variant) => !SETTING.test(variant)),
  );
  return state.length > 0
    ? state
    : own.filter((token) => statesOf(token).length > 0);
}

function styleOf(style: Node | undefined): string[] | null {
  switch (style?.type) {
    case undefined: {
      return [];
    }
    case "Identifier": {
      return style.name === "undefined" ? [] : null;
    }
    case "Literal": {
      return style.value === null ? [] : null;
    }
    case "TSAsExpression":
    case "TSSatisfiesExpression": {
      return styleOf(style.expression);
    }
    case "ConditionalExpression":
    case "LogicalExpression": {
      const sides =
        style.type === "ConditionalExpression"
          ? [style.consequent, style.alternate]
          : [style.operator === "&&" ? undefined : style.left, style.right];
      const merged = new Set<string>();
      for (const side of sides) {
        const properties = styleOf(side);
        if (properties === null) {
          return null;
        }
        for (const property of properties) {
          merged.add(property);
        }
      }
      return [...merged];
    }
    case "ObjectExpression": {
      break;
    }
    default: {
      return null;
    }
  }
  const properties: string[] = [];
  for (const property of style.properties ?? []) {
    const key = keyOf(property);
    if (key === null || key.startsWith("--")) {
      return null;
    }
    const css = key.replaceAll(
      /[A-Z]/g,
      (letter) => `-${letter.toLowerCase()}`,
    );
    const value = valueNode(property);
    if (
      !UNANIMATED.test(css) &&
      value?.type !== "Literal" &&
      !(value?.type === "TemplateLiteral" && !value.expressions?.length)
    ) {
      properties.push(css);
    }
  }
  return properties;
}

function changedBy(
  changes: string[],
  style: string[],
  major: number | undefined,
) {
  const groups = new Set<string>();
  const properties = new Set(style);
  const through = style.filter((property) => {
    const group = STYLE_GROUPS.find(([pattern]) => pattern.test(property));
    if (group) {
      groups.add(group[1]);
    }
    return !group;
  });
  for (const change of changes) {
    const [group, names = []] = changeOf(utilityOf(change), major) ?? [];
    if (group) {
      groups.add(group);
      for (const property of names) {
        properties.add(property);
      }
    }
  }
  return { groups, properties: [...properties], through };
}

function arbitraryAdvice(
  arbitrary: NonNullable<ReturnType<typeof arbitraryOf>>,
  token: string,
  changes: string[],
  style: string[] | null,
  major: number | undefined,
) {
  const utility = utilityOf(token);
  const { property, value } = arbitrary;
  const at = token.lastIndexOf(utility);
  const write = (properties: string[]) =>
    `${token.slice(0, at)}[${property}:${rewrite(value, properties)
      .join(",")
      .replaceAll(" ", "_")}]${token.slice(at + utility.length)}`;
  const { properties } = changedBy(changes, style ?? [], major);
  if (style === null || properties.length === 0) {
    return `Name what changes in place of all, as in ${write(["opacity"])}.`;
  }
  return properties.length === 1
    ? `Only ${sentence(properties)} changes here, so write ${write(properties)}.`
    : `${capitalized(sentence(properties))} change here, so write ${write(properties)}.`;
}

function capitalized(text: string) {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

const TRANSITION_KEYS = new Map([
  ["transition", true],
  ["transitionProperty", false],
  ["transition-property", false],
]);

function adviceFor(
  token: string,
  changes: string[],
  style: string[] | null,
  major: number | undefined,
) {
  if (style === null) {
    return NAMED;
  }
  const utility = utilityOf(token);
  const at = token.lastIndexOf(utility);
  const write = (named: string) =>
    `${token.slice(0, at)}${named}${token.slice(at + utility.length)}`;
  const { groups, properties, through } = changedBy(changes, style, major);
  const listed = write(`transition-[${properties.join(",")}]`);
  const labels = [...groups].map((group) =>
    group.replaceAll(/^transition-\[?|\]$/g, ""),
  );
  if (through.length > 0) {
    return `Its style sets ${sentence(through)}, so write ${listed}.`;
  }
  const [first, ...rest] = groups;
  if (first && rest.length === 0) {
    return `Only ${labels.join("")} changes here, so write ${write(first)}.`;
  }
  return first
    ? `${capitalized(sentence(labels))} change here, so write ${listed}.`
    : NAMED;
}

export const noTransitionAll = markupRule(
  { functions: list() },
  ({
    file,
    options: { functions },
    project: { root },
    report,
    source,
  }): Visitor => {
    let major: [number | undefined] | undefined;
    const majorOf = () => {
      major ??= [tailwindMajor(join(root, file))];
      return major[0];
    };
    const inspectStyle = (attribute: Node) => {
      const held = unwrapped(expressionOf(attribute));
      const opening = attribute.parent;
      if (held?.type !== "ObjectExpression" || !opening) {
        return;
      }
      for (const property of held.properties ?? []) {
        const key = keyOf(property) ?? "";
        const shorthand = TRANSITION_KEYS.get(key);
        const value = valueNode(property);
        const literal =
          value?.type === "Literal" && typeof value.value === "string";
        const text = literal
          ? String(value.value)
          : value?.type === "TemplateLiteral"
            ? (value.quasis ?? [])
                .map((quasi) => cookedOf(quasi) ?? "")
                .join("${}")
            : null;
        const all =
          shorthand === undefined || text === null
            ? null
            : allIn(text, shorthand);
        if (!value || !all) {
          continue;
        }
        const { strings } = classesOn(opening, functions);
        const tokens = strings.flatMap(({ text: written }) =>
          tokensOf(written),
        );
        const style = MOTION.includes(rootOf(elementOf(opening)) ?? "")
          ? null
          : styleOf(held);
        const { properties } = changedBy(
          changesOf(tokens, toggled(strings), ""),
          style ?? [],
          majorOf(),
        );
        const writtenKey =
          key === "transition-property" && property.key
            ? source.getText(property.key)
            : key;
        const quote = literal ? source.getText(value).charAt(0) : '"';
        const write = (named: string[]) =>
          `${writtenKey}: ${quote}${rewrite(all, named).join(", ")}${quote}`;
        const changed = sentence(properties.map(styleKey));
        let advice = `Name what changes in place of all, as in ${
          literal
            ? write(["opacity"])
            : `${writtenKey}: "${shorthand ? "opacity 150ms ease-out" : "opacity"}"`
        }.`;
        if (style !== null && properties.length > 0) {
          const fix = literal
            ? write(properties)
            : `${sentence(properties)} in place of all`;
          advice =
            properties.length === 1
              ? `Only ${changed} changes here, so write ${fix}.`
              : `${capitalized(changed)} change here, so write ${fix}.`;
        }
        report({
          message: `${writtenKey}: ${source.getText(value)} transitions every property, so a layout property that changes by accident animates too. ${advice}`,
          node: value,
        });
      }
    };
    const sites = classSites(functions, (strings, { attribute, tokens }) => {
      const found = strings.flatMap(({ node, text }) =>
        tokensOf(text).flatMap((token) => {
          const transition = allTransition(utilityOf(token));
          return transition ? [{ node, token, transition } as const] : [];
        }),
      );
      if (found.length === 0) {
        return;
      }
      const opening = attribute?.parent;
      const style = isSlotAttribute(attribute)
        ? null
        : opening && !MOTION.includes(rootOf(elementOf(opening)) ?? "")
          ? styleOf(expressionOf(attributeOf(opening, "style")))
          : [];
      for (const { node, token, transition } of found) {
        const box = boxOf(token);
        const changes = changesOf(tokens, toggled(strings), box);
        // The other box inherits from this style, so the rule cannot tell what it changes there.
        const ownStyle = box && style?.length ? null : style;
        const advice =
          transition === true
            ? adviceFor(token, changes, ownStyle, majorOf())
            : arbitraryAdvice(transition, token, changes, ownStyle, majorOf());
        report({
          message: `${token} transitions every property, so a layout property that changes by accident animates too. ${advice}`,
          node,
        });
      }
    });
    return {
      ...sites,
      JSXAttribute(node: Node) {
        sites["JSXAttribute"]?.(node);
        if (attributeName(node) === "style") {
          inspectStyle(node);
        }
      },
    };
  },
);
