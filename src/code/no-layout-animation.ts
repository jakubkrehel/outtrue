import {
  attributeName,
  cookedOf,
  elementName,
  elementOf,
  nameOf,
  type Node,
  rootOf,
  unwrapped,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { bindingOf, constantOf, objectOf } from "../lib/bindings.ts";
import {
  CLASS_FUNCTIONS,
  classSites,
  classStrings,
  constantsOf,
  tokensOf,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import {
  attributeOf,
  describe,
  expressionOf,
  keyOf,
  MOTION,
} from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";

const MEASURED = [
  "--radix-",
  "--popup-",
  "--positioner-",
  "--anchor-",
  "--available-",
  "--accordion-panel-",
  "--collapsible-panel-",
  "--drawer-",
  "--cmdk-",
];

const STATE =
  /^(?:hover|focus(?:-within|-visible)?|active|visited|target|open|inert|starting|checked|indeterminate|default|required|optional|valid|invalid|user-(?:valid|invalid)|in-range|out-of-range|placeholder-shown|autofill|read-only|enabled|disabled|(?:aria|data|has)-.+|\[[^@].*\])$/;

const RELATIVE = /^(?:not|group|peer|in)-(.+)$/;

const ELSEWHERE =
  /^(?:before|after|placeholder|file|marker|selection|first-line|first-letter|backdrop|details-content|\*{1,2}|\[&.*[_>+~].*)$/;

const SIDES = ["top", "right", "bottom", "left", "inline-start", "inline-end"];

function sidesOf(property: string) {
  const side = (name: string) => `${property}-${name}`;
  const block = [side("top"), side("bottom")];
  const inline = [
    side("right"),
    side("left"),
    side("inline-start"),
    side("inline-end"),
  ];
  const root = property.charAt(0);
  return {
    entries: {
      ...Object.fromEntries(SIDES.map((name) => [side(name), [side(name)]])),
      [property]: [...block, ...inline],
      [side("block")]: block,
      [side("block-end")]: [side("bottom")],
      [side("block-start")]: [side("top")],
      [side("inline")]: inline,
    },
    roots: {
      [root]: [...block, ...inline],
      [`${root}b`]: [side("bottom")],
      [`${root}e`]: [side("inline-end")],
      [`${root}l`]: [side("left")],
      [`${root}r`]: [side("right")],
      [`${root}s`]: [side("inline-start")],
      [`${root}t`]: [side("top")],
      [`${root}x`]: inline,
      [`${root}y`]: block,
    },
  };
}

const MARGIN = sidesOf("margin");

const PADDING = sidesOf("padding");

const INSET = [
  "top",
  "right",
  "bottom",
  "left",
  "inset-inline-start",
  "inset-inline-end",
];

const INSET_INLINE = [
  "right",
  "left",
  "inset-inline-start",
  "inset-inline-end",
];

const PROPERTIES: Record<string, string[]> = {
  ...MARGIN.entries,
  ...PADDING.entries,
  bottom: ["bottom"],
  "column-gap": ["column-gap"],
  gap: ["row-gap", "column-gap"],
  "grid-column-gap": ["column-gap"],
  "grid-gap": ["row-gap", "column-gap"],
  "grid-row-gap": ["row-gap"],
  inset: INSET,
  "inset-block": ["top", "bottom"],
  "inset-block-end": ["bottom"],
  "inset-block-start": ["top"],
  "inset-inline": INSET_INLINE,
  "inset-inline-end": ["inset-inline-end"],
  "inset-inline-start": ["inset-inline-start"],
  left: ["left"],
  "max-block-size": ["max-height"],
  "max-height": ["max-height"],
  "max-inline-size": ["max-width"],
  "max-width": ["max-width"],
  "min-block-size": ["min-height"],
  "min-height": ["min-height"],
  "min-inline-size": ["min-width"],
  "min-width": ["min-width"],
  right: ["right"],
  "row-gap": ["row-gap"],
  top: ["top"],
  "inline-size": ["width"],
  width: ["width"],
};

const ROOTS: Record<string, string[]> = {
  ...MARGIN.roots,
  ...PADDING.roots,
  bottom: ["bottom"],
  end: ["inset-inline-end"],
  gap: ["row-gap", "column-gap"],
  "gap-x": ["column-gap"],
  "gap-y": ["row-gap"],
  h: ["height"],
  inset: INSET,
  "inset-x": INSET_INLINE,
  "inset-y": ["top", "bottom"],
  left: ["left"],
  "max-h": ["max-height"],
  "max-w": ["max-width"],
  "min-h": ["min-height"],
  "min-w": ["min-width"],
  right: ["right"],
  size: ["width", "height"],
  start: ["inset-inline-start"],
  top: ["top"],
  w: ["width"],
};

const ROOT =
  /^(size|min-w|max-w|min-h|max-h|w|h|inset-x|inset-y|inset|top|right|bottom|left|start|end|gap-x|gap-y|gap|m[xytrblse]?|p[xytrblse]?)-(.+)$/;

const KEYWORD =
  /^(?:auto|fit|min|max|none|\[(?:auto|none|fit-content|min-content|max-content)\])$/;

const POSITION = new Set(INSET);

const HEIGHT = new Set(["max-height", "min-height"]);

const NEVER_COMPOSITED = new Set([
  ...Object.keys(PROPERTIES),
  "background",
  "background-color",
  "background-image",
  "background-position",
  "background-size",
  "block-size",
  "border",
  "border-color",
  "border-radius",
  "border-width",
  "box-shadow",
  "color",
  "fill",
  "flex",
  "flex-basis",
  "flex-grow",
  "flex-shrink",
  "font-size",
  "font-weight",
  "grid-template-columns",
  "grid-template-rows",
  "height",
  "letter-spacing",
  "line-height",
  "outline",
  "outline-color",
  "outline-offset",
  "outline-width",
  "stroke",
  "stroke-dasharray",
  "stroke-dashoffset",
  "text-decoration-color",
  "text-shadow",
]);

const TARGETS = [
  "animate",
  "exit",
  "whileDrag",
  "whileFocus",
  "whileHover",
  "whileInView",
  "whileTap",
];

function advise(advice: string, keys: string[]) {
  return keys.map((key): [string, string] => [key, advice]);
}

const MOTION_KEYS = new Map([
  ...advise(
    "Animate scaleX or clipPath instead, or set the size in className and add the layout prop.",
    [
      "width",
      "minWidth",
      "maxWidth",
      "inlineSize",
      "minInlineSize",
      "maxInlineSize",
    ],
  ),
  ...advise("Animate height to a measured value instead.", [
    "maxHeight",
    "minHeight",
    "maxBlockSize",
    "minBlockSize",
  ]),
  ...advise("Animate x instead.", [
    "left",
    "right",
    "insetInline",
    "insetInlineStart",
    "insetInlineEnd",
    "marginLeft",
    "marginRight",
    "marginInline",
    "marginInlineStart",
    "marginInlineEnd",
  ]),
  ...advise("Animate y instead.", [
    "top",
    "bottom",
    "insetBlock",
    "insetBlockStart",
    "insetBlockEnd",
    "marginTop",
    "marginBottom",
    "marginBlock",
    "marginBlockStart",
    "marginBlockEnd",
  ]),
  ...advise("Animate x and y instead.", ["inset", "margin"]),
  ...advise("Set the padding in className and add the layout prop instead.", [
    "padding",
    "paddingTop",
    "paddingRight",
    "paddingBottom",
    "paddingLeft",
    "paddingInline",
    "paddingInlineStart",
    "paddingInlineEnd",
    "paddingBlock",
    "paddingBlockStart",
    "paddingBlockEnd",
  ]),
  ...advise("Set the gap in className and add the layout prop instead.", [
    "gap",
    "rowGap",
    "columnGap",
  ]),
]);

const BLOCK_SPACING = /^(?:margin|padding)(?:Top|Bottom|Block(?:Start|End)?)?$/;

const SVG_PARTS =
  /^(?:circle|clipPath|defs|ellipse|fe[A-Z]\w*|filter|foreignObject|g|image|line|linearGradient|marker|mask|path|pattern|polygon|polyline|radialGradient|rect|stop|symbol|text|textPath|tspan|use)$/;

interface Setter {
  atoms: string[];
  box: string;
  token: string;
  value: string;
}

function sentence(items: string[]) {
  return items.length > 1
    ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`
    : items.join("");
}

function boxOf(token: string) {
  return variantsOf(token)
    .filter((variant) => ELSEWHERE.test(variant))
    .join(":");
}

function isStateVariant(variant: string): boolean {
  const named = variant.replace(/\/[\w-]+$/, "");
  const [, inner] = RELATIVE.exec(named) ?? [];
  return STATE.test(named) || (inner !== undefined && isStateVariant(inner));
}

function isState(token: string) {
  return variantsOf(token).some(
    (variant) => !ELSEWHERE.test(variant) && isStateVariant(variant),
  );
}

function setterOf(token: string): Setter | undefined {
  const utility = utilityOf(token);
  const arbitrary = /^\[([a-z-]+):(.+)\]$/.exec(utility);
  const [, root = "", value = ""] = arbitrary ?? ROOT.exec(utility) ?? [];
  const atoms = arbitrary
    ? (PROPERTIES[root] ??
      (/^(?:height|block-size)$/.test(root) ? ["height"] : undefined))
    : ROOTS[root];
  if (!atoms || (root === "inset" && /^(?:shadow|ring)(?:-|$)/.test(value))) {
    return undefined;
  }
  return { atoms, box: boxOf(token), token, value };
}

function toggled(node: Node | null | undefined): string[] {
  switch (node?.type) {
    case "ConditionalExpression":
    case "LogicalExpression": {
      return classStrings(node, constantsOf(node)).flatMap(({ text }) =>
        tokensOf(text),
      );
    }
    case "ObjectExpression": {
      return (node.properties ?? []).flatMap((property) =>
        tokensOf(keyOf(property) ?? ""),
      );
    }
    case "CallExpression": {
      return (node.arguments ?? []).flatMap(toggled);
    }
    case "ArrayExpression": {
      return (node.elements ?? []).flatMap(toggled);
    }
    case "TemplateLiteral": {
      return (node.expressions ?? []).flatMap(toggled);
    }
    case "JSXExpressionContainer":
    case "TSAsExpression":
    case "TSSatisfiesExpression": {
      return toggled(node.expression);
    }
    default: {
      return [];
    }
  }
}

function isDynamic(
  node: Node | null | undefined,
  seen = new Set<Node>(),
): boolean {
  const held = unwrapped(node);
  if (!held || seen.has(held)) {
    return false;
  }
  seen.add(held);
  switch (held.type) {
    case "Literal": {
      return false;
    }
    case "TemplateLiteral": {
      return (held.expressions ?? []).some((part) => isDynamic(part, seen));
    }
    case "UnaryExpression": {
      return isDynamic(held.argument, seen);
    }
    case "BinaryExpression": {
      return isDynamic(held.left, seen) || isDynamic(held.right, seen);
    }
    case "MemberExpression": {
      return isDynamic(held.object, seen);
    }
    case "Identifier": {
      if (nameOf(held) === "undefined") {
        return false;
      }
      const binding = bindingOf(held);
      if (binding?.kind === "const" && binding.init) {
        return isDynamic(binding.init, seen);
      }
      return binding !== null && binding.kind !== "import";
    }
    default: {
      return true;
    }
  }
}

function styleChanges(style: Node | null | undefined) {
  const atoms = new Set<string>();
  const variables = new Set<string>();
  const seen = new Set<Node>();
  const walk = (node: Node | null | undefined, toggles: boolean) => {
    const held = unwrapped(node);
    if (!held || seen.has(held)) {
      return;
    }
    seen.add(held);
    switch (held.type) {
      case "ObjectExpression": {
        for (const property of held.properties ?? []) {
          const key = keyOf(property);
          if (key === null || !(toggles || isDynamic(valueNode(property)))) {
            continue;
          }
          if (key.startsWith("--")) {
            variables.add(key);
          } else {
            const css = key.replaceAll(
              /[A-Z]/g,
              (letter) => `-${letter.toLowerCase()}`,
            );
            for (const atom of PROPERTIES[css] ?? []) {
              atoms.add(atom);
            }
          }
        }
        break;
      }
      case "ConditionalExpression": {
        walk(held.consequent, true);
        walk(held.alternate, true);
        break;
      }
      case "LogicalExpression": {
        if (held.operator !== "&&") {
          walk(held.left, true);
        }
        walk(held.right, true);
        break;
      }
      case "Identifier": {
        walk(constantOf(held), toggles);
        break;
      }
      default: {
        break;
      }
    }
  };
  walk(style, false);
  return { atoms, variables };
}

function stringOf(node: Node | undefined) {
  if (node?.type === "Literal") {
    return typeof node.value === "string" ? node.value : undefined;
  }
  const [quasi] = node?.type === "TemplateLiteral" ? (node.quasis ?? []) : [];
  return quasi && !node?.expressions?.length ? cookedOf(quasi) : undefined;
}

function variablesIn(value: string) {
  return [...value.matchAll(/--[\w-]+/g)].map(([name]) => name);
}

function adviceFor(atoms: string[]) {
  if (atoms.every((atom) => HEIGHT.has(atom))) {
    return "Animate height to a measured value instead.";
  }
  const moves = atoms.some(
    (atom) => POSITION.has(atom) || atom.startsWith("margin-"),
  );
  const sizes = atoms.some((atom) => /^(?:min-|max-)?width$/.test(atom));
  const other = atoms.some(
    (atom) =>
      !POSITION.has(atom) &&
      !atom.startsWith("margin-") &&
      !/^(?:min-|max-)?width$/.test(atom),
  );
  if (other) {
    return "Animate transform, opacity or clip-path instead, or give the element Motion's layout prop.";
  }
  if (moves && sizes) {
    return "Move the element with translate and resize it with scale or clip-path instead, or give it Motion's layout prop.";
  }
  return moves
    ? "Move the element with translate instead."
    : "Animate scale or clip-path instead, or give the element Motion's layout prop.";
}

function entriesOf(utility: string, prefix: string) {
  const match = new RegExp(`^${prefix}-\\[([^\\]]+)\\]$`).exec(utility);
  const entries = match?.[1]?.split(",");
  return entries?.every((entry) => /^-{0,2}[a-z][a-z-]*$/.test(entry))
    ? entries
    : undefined;
}

function settled(
  node: Node | null | undefined,
  seen = new Set<Node>(),
): number | string | undefined {
  const held = unwrapped(node);
  switch (held?.type) {
    case "Literal": {
      return typeof held.value === "number" || typeof held.value === "string"
        ? held.value
        : undefined;
    }
    case "TemplateLiteral": {
      return stringOf(held) ?? undefined;
    }
    case "UnaryExpression": {
      const inner = settled(held.argument, seen);
      return held.operator === "-" && typeof inner === "number"
        ? -inner
        : undefined;
    }
    case "Identifier": {
      return seen.has(held)
        ? undefined
        : settled(constantOf(held), new Set(seen).add(held));
    }
    default: {
      return undefined;
    }
  }
}

function literalish(
  node: Node | null | undefined,
  seen = new Set<Node>(),
): boolean {
  const held = unwrapped(node);
  if (settled(held) !== undefined) {
    return true;
  }
  switch (held?.type) {
    case "ConditionalExpression": {
      return (
        literalish(held.consequent, seen) && literalish(held.alternate, seen)
      );
    }
    case "ArrayExpression": {
      const frames = (held.elements ?? []).filter(
        (element) =>
          !(
            element === null ||
            (element.type === "Literal" && element.value === null)
          ),
      );
      return (
        frames.length > 0 && frames.every((frame) => literalish(frame, seen))
      );
    }
    case "Identifier": {
      return (
        !seen.has(held) && literalish(constantOf(held), new Set(seen).add(held))
      );
    }
    default: {
      return false;
    }
  }
}

function isSteady(values: Node[]) {
  const written = values.map((value) => settled(value));
  return (
    written.every((value) => value !== undefined) && new Set(written).size === 1
  );
}

function targetsOf(
  node: Node | null | undefined,
  found: { names: string[]; objects: Node[] },
) {
  const held = unwrapped(node);
  switch (held?.type) {
    case "ObjectExpression": {
      found.objects.push(held);
      break;
    }
    case "Literal":
    case "TemplateLiteral": {
      const name = stringOf(held);
      if (name) {
        found.names.push(name);
      }
      break;
    }
    case "ArrayExpression": {
      for (const element of held.elements ?? []) {
        targetsOf(element, found);
      }
      break;
    }
    case "ConditionalExpression": {
      targetsOf(held.consequent, found);
      targetsOf(held.alternate, found);
      break;
    }
    case "LogicalExpression": {
      if (held.operator !== "&&") {
        targetsOf(held.left, found);
      }
      targetsOf(held.right, found);
      break;
    }
    case "Identifier": {
      targetsOf(constantOf(held), found);
      break;
    }
    default: {
      break;
    }
  }
  return found;
}

export const noLayoutAnimation = ratcheted(
  { functions: list(CLASS_FUNCTIONS), measured: list(MEASURED) },
  ({ options: { functions, measured }, report, source }): Visitor => {
    let call: Node | undefined;
    const reported = new Set<Node>();

    const isMeasured = (value: string) =>
      variablesIn(value).some((name) =>
        measured.some((prefix) => name.startsWith(prefix)),
      );

    const transitions = (
      node: Node,
      token: string,
      {
        opening,
        site,
        tokens,
      }: {
        opening: Node | undefined;
        site: Node | undefined;
        tokens: string[];
      },
    ) => {
      const entries = entriesOf(utilityOf(token), "transition");
      if (!entries || entries.includes("all")) {
        return;
      }
      const box = boxOf(token);
      const flipped = new Set(toggled(site));
      const name = opening ? elementName(elementOf(opening)) : "";
      const style =
        opening &&
        box === "" &&
        !MOTION.includes(rootOf(elementOf(opening)) ?? "")
          ? styleChanges(expressionOf(attributeOf(opening, "style")))
          : { atoms: new Set<string>(), variables: new Set<string>() };
      const setters = tokens.flatMap((candidate) => {
        const setter = setterOf(candidate);
        return setter?.box === box ? [setter] : [];
      });
      const changed = entries.filter((entry) => {
        const atoms = PROPERTIES[entry];
        if (
          !atoms ||
          (name.endsWith("Positioner") &&
            atoms.every((atom) => POSITION.has(atom)))
        ) {
          return false;
        }
        const own = setters.filter((setter) =>
          setter.atoms.some((atom) => atoms.includes(atom)),
        );
        if (own.some(({ value }) => KEYWORD.test(value) || isMeasured(value))) {
          return false;
        }
        return (
          own.some(
            (setter) =>
              flipped.has(setter.token) ||
              isState(setter.token) ||
              variablesIn(setter.value).some((variable) =>
                style.variables.has(variable),
              ),
          ) || atoms.some((atom) => style.atoms.has(atom))
        );
      });
      if (changed.length === 0) {
        return;
      }
      const atoms = changed.flatMap((entry) => PROPERTIES[entry] ?? []);
      report({
        message: `${token} animates ${sentence(changed)}, which ${changed.length > 1 ? "run" : "runs"} layout on every frame. ${adviceFor(atoms)}`,
        node,
      });
    };

    const promotes = (
      node: Node,
      written: string,
      entries: string[],
      write: (kept: string[]) => string,
    ) => {
      const kept = entries.filter(
        (entry) => entry !== "all" && !NEVER_COMPOSITED.has(entry),
      );
      if (entries.includes("all")) {
        report({
          message: `${written} names all, which will-change does not accept, so the browser drops the whole declaration. ${
            kept.length > 0
              ? `Write ${write(kept)}.`
              : `Name the property that animates, as in ${write(["transform"])}.`
          }`,
          node,
        });
        return;
      }
      const dropped = entries.filter((entry) => NEVER_COMPOSITED.has(entry));
      if (dropped.length === 0) {
        return;
      }
      report({
        message: `${written} names ${sentence(dropped)}, which never ${dropped.length > 1 ? "animate" : "animates"} on the compositor, so the hint cannot help. ${
          kept.length > 0
            ? `Write ${write(kept)}.`
            : "Name transform, opacity or filter instead, or remove it."
        }`,
        node,
      });
    };

    const sites = classSites(functions, (strings, { attribute, tokens }) => {
      const opening = attribute?.parent;
      const site = attribute ? valueNode(attribute) : call;
      for (const { node, text } of strings) {
        for (const token of tokensOf(text)) {
          const utility = utilityOf(token);
          if (utility.startsWith("transition-[")) {
            transitions(node, token, { opening, site, tokens });
          } else if (utility.startsWith("will-change-[")) {
            const entries = entriesOf(utility, "will-change");
            const at = token.lastIndexOf(utility);
            if (entries) {
              promotes(
                node,
                token,
                entries,
                (kept) =>
                  `${token.slice(0, at)}will-change-[${kept.join(",")}]${token.slice(at + utility.length)}`,
              );
            }
          }
        }
      }
    });

    const animates = (opening: Node) => {
      const element = elementOf(opening);
      if (
        element?.type !== "JSXMemberExpression" ||
        !MOTION.includes(rootOf(element) ?? "") ||
        SVG_PARTS.test(nameOf(element.property) ?? "")
      ) {
        return;
      }
      const variants = objectOf(expressionOf(attributeOf(opening, "variants")));
      const initial = unwrapped(expressionOf(attributeOf(opening, "initial")));
      const skipsMount = initial?.type === "Literal" && initial.value === false;
      const found = new Map<
        string,
        { attributes: string[]; property: Node; values: Node[] }
      >();
      let collapses = false;
      for (const name of TARGETS) {
        const { names, objects } = targetsOf(
          expressionOf(attributeOf(opening, name)),
          { names: [], objects: [] },
        );
        for (const variant of names) {
          const held = objectOf(
            valueNode(
              (variants?.properties ?? []).find(
                (property) => keyOf(property) === variant,
              ),
            ),
          );
          if (held) {
            objects.push(held);
          }
        }
        for (const object of objects) {
          for (const property of object.properties ?? []) {
            const key = keyOf(property);
            const value = valueNode(property);
            collapses ||= key === "height" || key === "blockSize";
            if (
              key === null ||
              !value ||
              !MOTION_KEYS.has(key) ||
              !literalish(value) ||
              isMeasured(source.getText(value))
            ) {
              continue;
            }
            const entry = found.get(key) ?? {
              attributes: [],
              property,
              values: [],
            };
            if (!entry.attributes.includes(name)) {
              entry.attributes.push(name);
            }
            entry.values.push(value);
            found.set(key, entry);
          }
        }
      }
      for (const [key, { attributes, property, values }] of found) {
        if (
          reported.has(property) ||
          (skipsMount &&
            attributes.length === 1 &&
            attributes[0] === "animate" &&
            isSteady(values))
        ) {
          continue;
        }
        reported.add(property);
        const advice =
          collapses && BLOCK_SPACING.test(key)
            ? "Move it into an inner element's padding instead, so only the height animates."
            : (MOTION_KEYS.get(key) ?? "");
        report({
          message: `${sentence(attributes)} ${attributes.length > 1 ? "change" : "changes"} ${key} on ${describe(opening)}, which runs layout on every frame. ${advice}`,
          node: property,
        });
      }
    };

    const willChange = (attribute: Node) => {
      const style = objectOf(expressionOf(attribute));
      for (const property of style?.properties ?? []) {
        const written = stringOf(unwrapped(valueNode(property)));
        if (
          keyOf(property) !== "willChange" ||
          typeof written !== "string" ||
          reported.has(property)
        ) {
          continue;
        }
        reported.add(property);
        const entries = written.split(",").map((entry) => entry.trim());
        if (entries.every((entry) => /^-{0,2}[a-z][a-z-]*$/.test(entry))) {
          promotes(
            property,
            source.getText(property),
            entries,
            (kept) => `willChange: "${kept.join(", ")}"`,
          );
        }
      }
    };

    return {
      ...sites,
      CallExpression(node: Node) {
        call = node;
        sites["CallExpression"]?.(node);
      },
      JSXAttribute(node: Node) {
        sites["JSXAttribute"]?.(node);
        if (attributeName(node) === "style") {
          willChange(node);
        }
      },
      JSXOpeningElement(node: Node) {
        animates(node);
      },
    };
  },
);
