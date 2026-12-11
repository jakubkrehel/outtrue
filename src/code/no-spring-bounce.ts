import { dirname, join } from "node:path";

import {
  attributeName,
  cookedOf,
  type Fixer,
  holderOf,
  nameOf,
  type Node,
  unwrapped,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { constantOf, objectOf } from "../lib/bindings.ts";
import { keyOf } from "../lib/elements.ts";
import { readFresh } from "../lib/files.ts";
import { isFrom, sourceOf } from "../lib/imports.ts";
import { ratcheted } from "../lib/ratchet.ts";

const PACKAGES = ["motion", "framer-motion", "motion-dom"];

const HOOKS = new Set(["springValue", "useSpring"]);

const PHYSICS = ["stiffness", "damping", "mass"] as const;

type Physics = (typeof PHYSICS)[number];

const DEFAULTS: Record<Physics, number> = {
  damping: 10,
  mass: 1,
  stiffness: 100,
};

const SPRING_OPTIONS = ["bounce", "duration", "visualDuration", ...PHYSICS];

const FOREIGN = ["friction", "springDamping", "tension"];

const TRANSITION_OPTIONS = new Set([
  ...SPRING_OPTIONS,
  "at",
  "autoplay",
  "bounceDamping",
  "bounceStiffness",
  "default",
  "delay",
  "delayChildren",
  "driver",
  "ease",
  "elapsed",
  "from",
  "inherit",
  "keyframes",
  "layout",
  "max",
  "min",
  "mixer",
  "modifyTarget",
  "onComplete",
  "onPlay",
  "onRepeat",
  "onStop",
  "onUpdate",
  "out",
  "path",
  "power",
  "reduceMotion",
  "repeat",
  "repeatDelay",
  "repeatType",
  "restDelta",
  "restSpeed",
  "skipAnimations",
  "staggerChildren",
  "staggerDirection",
  "startTime",
  "timeConstant",
  "times",
  "type",
  "velocity",
  "when",
]);

const DATA = new Set([
  "ArrayExpression",
  "ArrowFunctionExpression",
  "FunctionExpression",
  "JSXElement",
  "JSXFragment",
  "Literal",
  "TemplateLiteral",
]);

const FALLBACK =
  "falls back to Motion's stiffness 100 and damping 10, which overshoot the target by 16%";

interface Shape {
  keys: Map<string, Node>;
  open: number[];
  order: Node[];
}

type Manifest = Record<string, Record<string, unknown> | null> | null;

function listsMotion(text: string) {
  try {
    const manifest = JSON.parse(text) as Manifest;
    return ["dependencies", "devDependencies", "peerDependencies"].some(
      (field) =>
        PACKAGES.some((name) => typeof manifest?.[field]?.[name] === "string"),
    );
  } catch {
    return false;
  }
}

function dependsOnMotion(file: string) {
  for (let folder = dirname(file); ; folder = dirname(folder)) {
    const manifest = readFresh(join(folder, "package.json"));
    if (manifest !== null && listsMotion(manifest)) {
      return true;
    }
    if (dirname(folder) === folder) {
      return false;
    }
  }
}

function numberOf(
  node: Node | null | undefined,
  seen = new Set<Node>(),
): number | undefined {
  const held = unwrapped(node);
  if (!held || seen.has(held)) {
    return undefined;
  }
  seen.add(held);
  if (held.type === "Literal") {
    return typeof held.value === "number" ? held.value : undefined;
  }
  if (
    held.type === "UnaryExpression" &&
    (held.operator === "-" || held.operator === "+")
  ) {
    const inner = numberOf(held.argument, seen);
    return inner !== undefined && held.operator === "-" ? -inner : inner;
  }
  return held.type === "Identifier"
    ? numberOf(constantOf(held), seen)
    : undefined;
}

function numbersOf(node: Node | null | undefined): number[] | undefined {
  const held = unwrapped(node);
  if (held?.type === "ConditionalExpression") {
    const consequent = numbersOf(held.consequent);
    const alternate = numbersOf(held.alternate);
    return consequent && alternate ? [...consequent, ...alternate] : undefined;
  }
  const value = numberOf(held);
  return value === undefined ? undefined : [value];
}

function numericLiteral(node: Node | null | undefined) {
  const held = unwrapped(node);
  return held?.type === "Literal" && typeof held.value === "number"
    ? held
    : undefined;
}

function sentence(items: string[]) {
  return items.length > 1
    ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`
    : items.join("");
}

function overshootOf(ratio: number) {
  return ratio < 1
    ? Math.exp((-ratio * Math.PI) / Math.sqrt(1 - ratio * ratio))
    : 0;
}

function insertAfter(node: Node, text: string) {
  const end = node.range?.[1];
  return end === undefined
    ? undefined
    : (fixer: Fixer) => fixer.replaceTextRange([end, end], text);
}

function replaced(node: Node | undefined, text: string) {
  const range = node?.range;
  return range
    ? (fixer: Fixer) => fixer.replaceTextRange(range, text)
    : undefined;
}

function isTransitionValue(object: Node) {
  const holder = holderOf(object);
  if (holder?.type === "JSXExpressionContainer") {
    return attributeName(holder.parent) === "transition";
  }
  return holder?.type === "Property" && keyOf(holder) === "transition";
}

function shapeOf(object: Node): Shape {
  const keys = new Map<string, Node>();
  const open: number[] = [];
  const order = object.properties ?? [];
  for (const [index, property] of order.entries()) {
    const key = property.type === "Property" ? keyOf(property) : null;
    const inherited = unwrapped(valueNode(property));
    if (
      key === null ||
      (key === "inherit" &&
        !(inherited?.type === "Literal" && inherited.value === false))
    ) {
      open.push(index);
    } else {
      keys.set(key, property);
    }
  }
  return { keys, open, order };
}

function holdsData({ keys }: Shape) {
  return [...keys].some(([key, property]) => {
    if (TRANSITION_OPTIONS.has(key)) {
      return false;
    }
    const held = unwrapped(valueNode(property));
    const value =
      held?.type === "Identifier"
        ? (unwrapped(constantOf(held)) ?? held)
        : held;
    return DATA.has(value?.type ?? "");
  });
}

function spreadsOf({ open, order }: Shape) {
  return open.flatMap((index) => {
    const entry = order[index];
    return entry?.type === "SpreadElement"
      ? [objectOf(entry.argument) ?? null]
      : [];
  });
}

export const noSpringBounce = ratcheted(
  {},
  ({ file, project: { root }, report, source }): Visitor => {
    let fromMotion = false;
    let installed: boolean | undefined;
    const hooks = new Set<string>();
    const generators = new Set<string>();
    const objects: Node[] = [];
    const calls: Node[] = [];
    const checked = new Set<Node>();

    const text = (node: Node) => source.getText(node).replaceAll(/\s+/g, " ");

    const typeOf = (property: Node | undefined) => {
      if (!property) {
        return "none";
      }
      const value = unwrapped(valueNode(property));
      if (value?.type === "Literal") {
        return value.value === "spring" ? "spring" : "other";
      }
      if (value?.type === "TemplateLiteral" && !value.expressions?.length) {
        const [quasi] = value.quasis ?? [];
        return quasi && cookedOf(quasi) === "spring" ? "spring" : "other";
      }
      return value?.type === "Identifier" && generators.has(nameOf(value) ?? "")
        ? "spring"
        : "unknown";
    };

    const overrides = (object: Node, seen: Set<Node>): boolean => {
      if (seen.has(object)) {
        return false;
      }
      seen.add(object);
      const shape = shapeOf(object);
      const kind = typeOf(shape.keys.get("type"));
      return (
        kind === "other" ||
        kind === "unknown" ||
        PHYSICS.some((key) => shape.keys.has(key)) ||
        spreadsOf(shape).some((held) => held !== null && overrides(held, seen))
      );
    };

    const springs = (object: Node, seen: Set<Node>): boolean => {
      if (seen.has(object)) {
        return false;
      }
      seen.add(object);
      const shape = shapeOf(object);
      return (
        typeOf(shape.keys.get("type")) === "spring" ||
        spreadsOf(shape).some((held) => held === null || springs(held, seen))
      );
    };

    const bounced = (
      object: Node,
      shape: Shape,
      bounce: Node,
      springy: boolean,
    ) => {
      const at = shape.order.indexOf(bounce);
      const spreads = spreadsOf(shape);
      if (
        shape.open.some((index) => index > at) ||
        !numbersOf(valueNode(bounce))?.some((value) => value > 0) ||
        spreads.some(
          (held) => held !== null && overrides(held, new Set([object])),
        ) ||
        !(
          springy ||
          spreads.some(
            (held) => held === null || springs(held, new Set([object])),
          )
        )
      ) {
        return;
      }
      report({
        fix: replaced(numericLiteral(valueNode(bounce)), "0"),
        message: `${text(bounce)} makes this spring overshoot its target. Write bounce: 0.`,
        node: bounce,
      });
    };

    const physics = ({ keys, order }: Shape) => {
      const values = { ...DEFAULTS };
      for (const key of PHYSICS) {
        if (keys.has(key)) {
          const value = numberOf(valueNode(keys.get(key)));
          if (value === undefined) {
            return;
          }
          values[key] = value;
        }
      }
      const { damping, mass, stiffness } = values;
      if (!(stiffness > 0 && mass > 0 && damping >= 0)) {
        return;
      }
      const overshoot = overshootOf(
        damping / (2 * Math.sqrt(stiffness * mass)),
      );
      const written = order.filter((property) =>
        PHYSICS.some((key) => keys.get(key) === property),
      );
      const last = written.at(-1);
      if (overshoot < 0.02 || !last) {
        return;
      }
      const critical = Math.ceil(2 * Math.sqrt(stiffness * mass) - 1e-9);
      const [first = "", ...rest] = [
        ...PHYSICS.flatMap((key) => {
          const property = keys.get(key);
          return property ? [text(property)] : [];
        }),
        ...(["stiffness", "damping"] as const).flatMap((key) =>
          keys.has(key) ? [] : [`the default ${key} of ${DEFAULTS[key]}`],
        ),
      ];
      const damped = keys.get("damping");
      report({
        fix: damped
          ? replaced(numericLiteral(valueNode(damped)), `${critical}`)
          : insertAfter(last, `, damping: ${critical}`),
        message: `${first} with ${sentence(rest)} overshoots its target by ${Math.round(overshoot * 100)}%. Write damping: ${critical}.`,
        node: damped ?? last,
      });
    };

    const isMotion = (object: Node, keys: Map<string, Node>) =>
      fromMotion ||
      ((SPRING_OPTIONS.some((key) => keys.has(key)) ||
        isTransitionValue(object)) &&
        (installed ??= dependsOnMotion(join(root, file))));

    const inspect = (object: Node, hook?: string) => {
      if (checked.has(object)) {
        return;
      }
      checked.add(object);
      const shape = shapeOf(object);
      const { keys, open } = shape;
      const kind = typeOf(keys.get("type"));
      const bounce = keys.get("bounce");
      if (
        kind === "other" ||
        kind === "unknown" ||
        FOREIGN.some((key) => keys.has(key)) ||
        (hook === undefined && holdsData(shape))
      ) {
        return;
      }
      if (kind === "none" && hook === undefined) {
        if (fromMotion && bounce && open.length > 0) {
          bounced(object, shape, bounce, false);
        }
        return;
      }
      if (hook === undefined && !isMotion(object, keys)) {
        return;
      }
      const durations = numbersOf(valueNode(keys.get("duration")));
      if (durations?.every((value) => value === 0)) {
        return;
      }
      if (PHYSICS.some((key) => keys.has(key))) {
        if (open.length === 0) {
          physics(shape);
        }
        return;
      }
      if (bounce) {
        bounced(object, shape, bounce, true);
        return;
      }
      if (open.length > 0) {
        return;
      }
      const duration = keys.get("duration");
      const visual = keys.get("visualDuration");
      const type = keys.get("type");
      // Motion resolves visualDuration with a bounce of 0 once duration makes the spring time-based.
      if (duration && visual) {
        return;
      }
      if (duration) {
        if (durations?.some((value) => value > 0)) {
          report({
            fix: insertAfter(duration, ", bounce: 0"),
            message: `${text(duration)} with no bounce gives this spring Motion's default bounce, so it overshoots its target. Add bounce: 0.`,
            node: duration,
          });
        }
      } else if (visual) {
        report({
          fix: insertAfter(visual, ", bounce: 0"),
          message: `${text(visual)} with no bounce is ignored, so this spring ${FALLBACK}. Add bounce: 0.`,
          node: visual,
        });
      } else {
        report({
          message:
            hook === undefined && type
              ? `${text(type)} with no duration, bounce or physics ${FALLBACK}. Add duration: 0.3 and bounce: 0.`
              : `These ${hook ?? "spring"} options set no duration, bounce or physics, so the spring ${FALLBACK}. Add visualDuration: 0.3 and bounce: 0.`,
          node: object,
        });
      }
    };

    const generated = (call: Node) => {
      const [first, second] = call.arguments ?? [];
      const callee = nameOf(call.callee) ?? "spring";
      const options = objectOf(first);
      if (options) {
        inspect(options, callee);
        return;
      }
      const visual = numberOf(first);
      if (!first || visual === undefined || visual <= 0) {
        return;
      }
      if (!second) {
        report({
          fix: insertAfter(first, ", 0"),
          message: `${text(call)} leaves out the bounce, so Motion gives the spring its default bounce and it overshoots its target. Pass 0 as the second argument.`,
          node: call,
        });
        return;
      }
      if (numbersOf(second)?.some((value) => value > 0)) {
        report({
          fix: replaced(numericLiteral(second), "0"),
          message: `${text(second)} as the bounce of ${callee}() makes the spring overshoot its target. Pass 0.`,
          node: second,
        });
      }
    };

    const hooked = (call: Node, callee: string) => {
      const [, options] = call.arguments ?? [];
      const held = objectOf(options);
      if (held) {
        inspect(held, callee);
      } else if (!options) {
        report({
          message: `${callee} with no options ${FALLBACK}. Pass { visualDuration: 0.3, bounce: 0 }.`,
          node: call,
        });
      }
    };

    return {
      CallExpression(node: Node) {
        calls.push(node);
      },
      ImportDeclaration(node: Node) {
        if (!isFrom(sourceOf(node) ?? "", PACKAGES)) {
          return;
        }
        fromMotion = true;
        for (const specifier of node.specifiers ?? []) {
          const imported = nameOf(specifier.imported);
          const local = nameOf(specifier.local);
          if (local && imported && HOOKS.has(imported)) {
            hooks.add(local);
          } else if (local && imported === "spring") {
            generators.add(local);
          }
        }
      },
      ObjectExpression(node: Node) {
        objects.push(node);
      },
      "Program:exit"() {
        for (const call of calls) {
          const callee = nameOf(call.callee) ?? "";
          if (
            (call.arguments ?? []).some(({ type }) => type === "SpreadElement")
          ) {
            continue;
          }
          if (generators.has(callee)) {
            generated(call);
          } else if (hooks.has(callee)) {
            hooked(call, callee);
          }
        }
        for (const object of objects) {
          inspect(object);
        }
      },
    };
  },
);
