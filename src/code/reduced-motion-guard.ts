import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

import {
  cookedOf,
  nameOf,
  type Node,
  unwrapped,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { objectOf } from "../lib/bindings.ts";
import {
  attributeOf,
  describe,
  expressionOf,
  holders,
  isOn,
  keyOf,
} from "../lib/elements.ts";
import { readFresh } from "../lib/files.ts";
import {
  literalText,
  motionTargets,
  variantNamed,
} from "../lib/motion-targets.ts";
import { isImportedMotion } from "../lib/motion.ts";
import { boolean } from "../lib/options.ts";
import { pathFrom, SOURCE_FILE, TEST_FILE } from "../lib/paths.ts";
import { sentence } from "../lib/messages.ts";
import { ratcheted } from "../lib/ratchet.ts";

const REDUCED_MOTION =
  /reduc(?:e|ed|es|ing)?[\s_-]?motion|motion-?safe|motion-reduce/i;

const MOTION_GUARD =
  /<[\w.]+\s(?:[^<>]|=>)*?\breducedMotion\s*=\s*(?:\{(?!\s*["'`]never["'`]\s*\})|"(?!never")|'(?!never'))|\bMotionGlobalConfig\b/;

const CONFIGURED = /\breducedMotion\s*:\s*(?!["'`]never["'`])[\w"'`(!]/;

const SETUP =
  /(?:^|\/)(?:(?:jest|vitest|playwright)[.-]setup|setup-?tests?|tests?-?setup)\.[cm]?[jt]sx?$|(?:^|\/)test-?utils\//i;

const SKIPPED = new Set([
  "build",
  "coverage",
  "dist",
  "node_modules",
  "out",
  "public",
  "storybook-static",
]);

const LARGEST = 1_000_000;

// Files are linted back to back, so a pause this long means a new lint run, which scans again.
const PAUSE = 1000;

const MOVES = new Set([
  "x",
  "y",
  "z",
  "translateX",
  "translateY",
  "translateZ",
  "scale",
  "scaleX",
  "scaleY",
  "scaleZ",
  "skew",
  "skewX",
  "skewY",
  "rotateX",
  "rotateY",
]);

const TARGETS = [
  "initial",
  "animate",
  "exit",
  "whileHover",
  "whileInView",
  "whileFocus",
];

const TRANSFORM = /([a-zA-Z0-9]+)\(([^)]*)\)/g;

const AXES: Record<string, string[]> = {
  perspective: ["transformPerspective"],
  rotate: ["rotate"],
  rotateX: ["rotateX"],
  rotateY: ["rotateY"],
  rotateZ: ["rotateZ"],
  scale: ["scale"],
  scale3d: ["scaleX", "scaleY", "scaleZ"],
  scaleX: ["scaleX"],
  scaleY: ["scaleY"],
  scaleZ: ["scaleZ"],
  skew: ["skew"],
  skewX: ["skewX"],
  skewY: ["skewY"],
  translate: ["x", "y"],
  translate3d: ["x", "y", "z"],
  translateX: ["x"],
  translateY: ["y"],
  translateZ: ["z"],
};

const PAIRS: Record<string, string[]> = {
  scale: ["scaleX", "scaleY"],
  skew: ["skewX", "skewY"],
};

const UNMOVED = new Set(["rotate", "rotateZ"]);

const BLUR = /blur\(\s*(-?[\d.]+)/g;

interface Seen {
  animate: (Node | undefined)[];
  initial: (Node | undefined)[];
  other: (Node | undefined)[];
}

interface Targets {
  initialKnown: boolean;
  initialOff: boolean;
  style: Map<string, Node | undefined> | null;
  values: Map<string, Seen>;
}

function hasMotionGuard(text: string) {
  return (
    (text.includes("reducedMotion") || text.includes("MotionGlobalConfig")) &&
    (MOTION_GUARD.test(text) ||
      (text.includes("MotionConfig") && CONFIGURED.test(text)))
  );
}

function isWorkspace(folder: string) {
  if (existsSync(join(folder, "pnpm-workspace.yaml"))) {
    return true;
  }
  try {
    const manifest: unknown = JSON.parse(
      readFresh(join(folder, "package.json")) ?? "null",
    );
    return (
      typeof manifest === "object" &&
      manifest !== null &&
      "workspaces" in manifest
    );
  } catch {
    return false;
  }
}

// A workspace rarely appears mid-session, so like the package roots in paths.ts this is never re-read.
const workspaces = new Map<string, string | null>();

function workspaceAbove(folder: string): string | null {
  const known = workspaces.get(folder);
  if (known !== undefined) {
    return known;
  }
  const parent = dirname(folder);
  // The walk ends at the repository, so a stray package.json above it never widens the scan. A submodule's .git is a file, so the workspace around it is still found.
  const repository = statSync(join(folder, ".git"), {
    throwIfNoEntry: false,
  })?.isDirectory();
  let found: string | null = null;
  if (isWorkspace(folder)) {
    found = folder;
  } else if (parent !== folder && !repository) {
    found = workspaceAbove(parent);
  }
  workspaces.set(folder, found);
  return found;
}

const files = new Map<string, { guarded: boolean; modified: number }>();

function guards(path: string) {
  const stats = statSync(path, { throwIfNoEntry: false });
  if (!stats || stats.size > LARGEST) {
    return false;
  }
  const known = files.get(path);
  if (known?.modified === stats.mtimeMs) {
    return known.guarded;
  }
  const guarded = hasMotionGuard(readFileSync(path, "utf8"));
  files.set(path, { guarded, modified: stats.mtimeMs });
  return guarded;
}

function guardedUnder(root: string) {
  const pending = [root];
  for (let folder = pending.pop(); folder; folder = pending.pop()) {
    let entries;
    try {
      entries = readdirSync(folder, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!(entry.name.startsWith(".") || SKIPPED.has(entry.name))) {
          pending.push(path);
        }
      } else if (
        entry.isFile() &&
        SOURCE_FILE.test(entry.name) &&
        !TEST_FILE.test(pathFrom(root, path)) &&
        !SETUP.test(pathFrom(root, path)) &&
        guards(path)
      ) {
        return true;
      }
    }
  }
  return false;
}

const scans = new Map<string, { guarded: boolean; used: number }>();

function motionGuarded(root: string) {
  const scanRoot = workspaceAbove(root) ?? root;
  const last = scans.get(scanRoot);
  const guarded =
    last && performance.now() - last.used < PAUSE
      ? last.guarded
      : guardedUnder(scanRoot);
  scans.set(scanRoot, { guarded, used: performance.now() });
  return guarded;
}

function isSet(opening: Node, name: string) {
  const attribute = attributeOf(opening, name);
  const written = unwrapped(expressionOf(attribute));
  return (
    isOn(attribute) &&
    !(written?.type === "Identifier" && nameOf(written) === "undefined")
  );
}

function stringsOf(node: Node | null | undefined): string[] {
  const held = unwrapped(node);
  const label = literalText(held);
  if (label !== undefined) {
    return [label];
  }
  switch (held?.type) {
    case "ArrayExpression": {
      return (held.elements ?? []).flatMap(stringsOf);
    }
    case "ConditionalExpression": {
      return [...stringsOf(held.consequent), ...stringsOf(held.alternate)];
    }
    case "LogicalExpression": {
      return [...stringsOf(held.left), ...stringsOf(held.right)];
    }
    default: {
      return [];
    }
  }
}

function writtenTargets(opening: Node) {
  return TARGETS.map(
    (target) => [target, expressionOf(attributeOf(opening, target))] as const,
  );
}

function styleOf(opening: Node) {
  const style = attributeOf(opening, "style");
  const written = unwrapped(expressionOf(style));
  const entries = new Map<string, Node | undefined>();
  if (style === undefined) {
    return entries;
  }
  if (written?.type !== "ObjectExpression") {
    return null;
  }
  for (const property of written.properties ?? []) {
    const key = keyOf(property);
    if (key === null) {
      return null;
    }
    entries.set(key, valueNode(property));
  }
  return entries;
}

function valuesOf(opening: Node, inherited: () => Node | undefined): Targets {
  const values = new Map<string, Seen>();
  const variants = objectOf(expressionOf(attributeOf(opening, "variants")));
  const own = writtenTargets(opening);
  const inherit = attributeOf(opening, "inherit");
  const holder =
    variants &&
    own.every(([, written]) => !written) &&
    (inherit === undefined || isOn(inherit))
      ? inherited()
      : undefined;
  const source = holder ?? opening;
  const initial = attributeOf(source, "initial");
  const start = unwrapped(expressionOf(initial));
  const initialOff = start?.type === "Literal" && start.value === false;
  let initialKnown =
    initial === undefined ||
    initialOff ||
    !holder ||
    stringsOf(start).length > 0;
  const targets = holder
    ? writtenTargets(holder).map(
        ([target, written]) =>
          [
            target,
            stringsOf(written).flatMap((label) =>
              variantNamed(variants, label),
            ),
          ] as const,
      )
    : own.map(
        ([target, written]) =>
          [
            target,
            target === "initial" && initialOff
              ? []
              : motionTargets(written, variants),
          ] as const,
      );
  for (const [target, objects] of targets) {
    for (const object of objects) {
      if (!object) {
        initialKnown &&= target !== "initial";
        continue;
      }
      for (const property of object.properties ?? []) {
        const key = keyOf(property);
        if (key === null) {
          initialKnown &&= target !== "initial";
          continue;
        }
        const seen = values.get(key) ?? { animate: [], initial: [], other: [] };
        seen[
          target === "initial" || target === "animate" ? target : "other"
        ].push(valueNode(property));
        values.set(key, seen);
      }
    }
  }
  return { initialKnown, initialOff, style: styleOf(opening), values };
}

function identityOf(key: string) {
  return key.startsWith("scale") ? "1" : "0";
}

function canonical(text: string) {
  const trimmed = text.trim();
  const number = Number.parseFloat(trimmed);
  if (number === 0) {
    return "0";
  }
  return /^-?[\d.]+(?:px)?$/.test(trimmed) ? String(number) : trimmed;
}

function expanded<Read>(
  value: Node | null | undefined,
  read: (text: string) => Read,
): Read[] | undefined {
  const held = unwrapped(value);
  if (
    (held?.type === "Identifier" && nameOf(held) === "undefined") ||
    (held?.type === "Literal" && held.value === null)
  ) {
    return [];
  }
  if (
    held?.type === "ArrayExpression" ||
    held?.type === "ConditionalExpression"
  ) {
    const parts =
      held.type === "ArrayExpression"
        ? (held.elements ?? [])
        : [held.consequent, held.alternate];
    const each = parts.map((part) => expanded(part, read));
    return each.includes(undefined)
      ? undefined
      : each.flatMap((part) => part ?? []);
  }
  const negated =
    held?.type === "UnaryExpression" && held.operator === "-"
      ? unwrapped(held.argument)
      : undefined;
  if (negated?.type === "Literal" && typeof negated.value === "number") {
    return [read(String(-negated.value))];
  }
  const text =
    held?.type === "Literal" && typeof held.value === "number"
      ? String(held.value)
      : literalText(held);
  return text === undefined ? undefined : [read(text)];
}

function framesOf<Read>(
  key: string,
  { initialKnown, initialOff, style, values }: Targets,
  read: (text: string) => Read,
  rest: Read,
) {
  const { animate = [], initial = [], other = [] } = values.get(key) ?? {};
  const later = [...animate, ...other];
  if (later.length === 0) {
    return [];
  }
  let start: (Read | undefined)[] = [rest];
  if (
    initial.length > 0 ||
    (initialOff && animate.length > 0) ||
    !initialKnown ||
    style === null
  ) {
    start = [];
  } else if (style.has(key)) {
    start = expanded(style.get(key), read) ?? [];
  }
  return [
    ...start,
    ...[...initial, ...later].flatMap(
      (value) => expanded(value, read) ?? [undefined],
    ),
  ];
}

function moves(targets: Targets) {
  return [...targets.values.keys()].filter((key) => {
    if (!MOVES.has(key)) {
      return false;
    }
    const frames = framesOf(key, targets, canonical, identityOf(key));
    return frames.includes(undefined) || new Set(frames).size > 1;
  });
}

function transformOf(text: string) {
  const keys = new Map<string, string>();
  for (const [, name = "", args = ""] of text.matchAll(TRANSFORM)) {
    const values = args
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(canonical);
    const axes = (values.length > 1 ? PAIRS[name] : undefined) ?? AXES[name];
    if (!Array.isArray(axes)) {
      return null;
    }
    for (const [index, axis] of axes.entries()) {
      keys.set(axis, values[index] ?? identityOf(axis));
    }
  }
  return keys;
}

function axisOf(map: Map<string, string>, axis: string) {
  return map.get(axis) ?? identityOf(axis);
}

function transformed(targets: Targets) {
  const frames = framesOf("transform", targets, (text) => text.trim(), "none");
  const known = frames.filter((frame) => frame !== undefined);
  const dynamic = known.length < frames.length;
  const parsed = known.map(transformOf);
  const maps = parsed.filter((map) => map !== null);
  if (maps.length < parsed.length) {
    return dynamic || new Set(known).size > 1 ? [] : undefined;
  }
  const axes = [...new Set(maps.flatMap((map) => [...map.keys()]))];
  const moving = axes.some(
    (axis) =>
      !UNMOVED.has(axis) &&
      (dynamic || new Set(maps.map((map) => axisOf(map, axis))).size > 1),
  );
  return moving
    ? axes.filter((axis) =>
        maps.some((map) => axisOf(map, axis) !== identityOf(axis)),
      )
    : undefined;
}

function blurOf(text: string) {
  const amounts = [...text.matchAll(BLUR)].map(([, amount = "0"]) => amount);
  return canonical(amounts.join(" ") || "0");
}

function blurs(targets: Targets) {
  const {
    animate = [],
    initial = [],
    other = [],
  } = targets.values.get("filter") ?? {};
  const dynamic = [...initial, ...animate, ...other].some((value) => {
    const held = unwrapped(value);
    return (
      held?.type === "TemplateLiteral" &&
      (held.expressions ?? []).length > 0 &&
      (held.quasis ?? []).some((quasi) =>
        (cookedOf(quasi) ?? "").includes("blur("),
      )
    );
  });
  const frames = framesOf("filter", targets, blurOf, "0").filter(
    (frame) => frame !== undefined,
  );
  return (
    animate.length + other.length > 0 && (dynamic || new Set(frames).size > 1)
  );
}

export const reducedMotionGuard = ratcheted(
  { filter: boolean(false) },
  ({ isTest, options: { filter }, project, report, source }): Visitor => {
    const openings: Node[] = [];
    if (isTest) {
      return {};
    }
    return {
      JSXOpeningElement(node: Node) {
        openings.push(node);
      },
      "Program:exit"() {
        const text = source.getText();
        if (REDUCED_MOTION.test(text)) {
          return;
        }
        let guarded: boolean | undefined;
        const isGuarded = () =>
          (guarded ??= hasMotionGuard(text) || motionGuarded(project.root));
        for (const opening of openings) {
          if (
            !isImportedMotion(opening) ||
            isOn(attributeOf(opening, "drag"))
          ) {
            continue;
          }
          const values = valuesOf(opening, () =>
            holders(opening).find(
              (above) =>
                isImportedMotion(above) &&
                writtenTargets(above).some(
                  ([, written]) => stringsOf(written).length > 0,
                ),
            ),
          );
          const names = [
            ...moves(values),
            ...["layout", "layoutId"].filter((name) => isSet(opening, name)),
          ];
          const keys = transformed(values);
          if (names.length > 0 && !isGuarded()) {
            report({
              message: `${describe(opening)} animates ${sentence(names)}, and nothing in this project turns Motion down for reduced motion, so it still moves when the system asks for less. Wrap the app in <MotionConfig reducedMotion="user">, or branch on useReducedMotion() here.`,
              node: opening,
            });
          } else if (keys) {
            const cause = isGuarded()
              ? 'which <MotionConfig reducedMotion="user"> leaves running'
              : "and nothing in this project turns Motion down for reduced motion";
            let fix = `Write ${sentence(keys)} in its place and wrap the app in <MotionConfig reducedMotion="user">, or branch on useReducedMotion() here.`;
            if (keys.length === 0) {
              fix =
                "Branch on useReducedMotion() here and keep only opacity when it returns true.";
            } else if (isGuarded()) {
              fix = `Write ${sentence(keys)} in its place, which MotionConfig turns off, or branch on useReducedMotion() here.`;
            }
            report({
              message: `${describe(opening)} animates transform, ${cause}, so it still moves when the system asks for less. ${fix}`,
              node: opening,
            });
          } else if ((filter || !isGuarded()) && blurs(values)) {
            report({
              message: `${describe(opening)} animates filter, which <MotionConfig reducedMotion="user"> leaves running, so the blur still plays when the system asks for less. Branch on useReducedMotion() here and keep only opacity when it returns true.`,
              node: opening,
            });
          }
        }
      },
    };
  },
);
