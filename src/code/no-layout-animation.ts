import {
  attributeName,
  elementName,
  elementOf,
  nameOf,
  type Node,
  unwrapped,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { bindingOf, constantOf } from "../lib/bindings.ts";
import {
  CLASS_FUNCTIONS,
  classSites,
  tokensOf,
  utilityOf,
} from "../lib/classes.ts";
import { attributeOf, expressionOf, keyOf } from "../lib/elements.ts";
import { list } from "../lib/options.ts";
import { isMotionMember } from "../lib/motion.ts";
import { sentence } from "../lib/messages.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { boxOf, statesOf, toggled } from "../lib/transition-classes.ts";
import { motionCheck } from "./no-layout-animation/motion.ts";
import {
  INSET,
  PROPERTIES,
  ROOT,
  ROOTS,
} from "./no-layout-animation/properties.ts";
import { willChangeCheck } from "./no-layout-animation/will-change.ts";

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

const KEYWORD =
  /^(?:auto|fit|min|max|none|\[(?:auto|none|fit-content|min-content|max-content)\])$/;

const POSITION = new Set(INSET);

const HEIGHT = new Set(["max-height", "min-height"]);

interface Setter {
  atoms: string[];
  box: string;
  token: string;
  value: string;
}

function isStateVariant(variant: string): boolean {
  const named = variant.replace(/\/[\w-]+$/, "");
  const [, inner] = RELATIVE.exec(named) ?? [];
  return STATE.test(named) || (inner !== undefined && isStateVariant(inner));
}

function isState(token: string) {
  return statesOf(token).some(isStateVariant);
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
  const sizes = atoms.some((atom) => /^(?:min|max)-width$/.test(atom));
  const other = atoms.some(
    (atom) =>
      !POSITION.has(atom) &&
      !atom.startsWith("margin-") &&
      !/^(?:min|max)-width$/.test(atom),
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

export const noLayoutAnimation = ratcheted(
  { functions: list(CLASS_FUNCTIONS), measured: list(MEASURED) },
  ({ options: { functions, measured }, report, source }): Visitor => {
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
        opening && box === "" && !isMotionMember(opening)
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

    const animates = motionCheck(report, source, isMeasured);
    const { promotes, willChange } = willChangeCheck(report, source);
    const sites = classSites(
      functions,
      (strings, { attribute, root: site, tokens }) => {
        const opening = attribute?.parent;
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
      },
    );

    return {
      ...sites,
      JSXAttribute(node: Node) {
        sites["JSXAttribute"]?.(node);
        if (attributeName(node) === "style") {
          willChange(node);
        }
      },
      JSXOpeningElement: animates,
    };
  },
  "classes",
);
