import { join } from "node:path";

import {
  attributeName,
  isClassAttribute,
  nameOf,
  type Node,
  unwrapped,
  valueNode,
  type Visitor,
} from "../lib/ast.ts";
import { hasClassList } from "../lib/class-inputs.ts";
import { CLASS_FUNCTIONS, classAttribute } from "../lib/classes.ts";
import { attributeOf, expressionOf, holders, keyOf } from "../lib/elements.ts";
import { boolean, list, option } from "../lib/options.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { tailwindVersion } from "../lib/tailwind.ts";
import { leavesClass, partsOf, walkOf } from "./text-contrast/classes.ts";
import { type Reading, statesOf } from "./text-contrast/conditions.ts";
import {
  interactionPairs,
  measure,
  paintsOf,
  pairsOf,
} from "./text-contrast/measure.ts";
import {
  forcedOf,
  isCovered,
  typeOfText,
  rendersText,
} from "./text-contrast/render.ts";
import { reportsOf } from "./text-contrast/reports.ts";
import { modelFor, trustedModel } from "./text-contrast/theme.ts";

function spreadMayReplaceClass(opening: Node) {
  const attributes = opening.attributes ?? [];
  const index = attributes.findIndex(isClassAttribute);
  return attributes
    .slice(index + 1)
    .some(
      (attribute) =>
        attribute.type === "JSXSpreadAttribute" &&
        !leavesClass(unwrapped(attribute.argument) ?? undefined),
    );
}

function isOnLiterally(attribute: Node | undefined) {
  if (!attribute) {
    return false;
  }
  const held = expressionOf(attribute);
  return held === undefined || held.value === true || held.value === "true";
}

function isDisabled(opening: Node) {
  return [opening, ...holders(opening)].some(
    (each) =>
      isOnLiterally(attributeOf(each, "disabled")) ||
      isOnLiterally(attributeOf(each, "aria-disabled")),
  );
}

function stylesOf(attribute: Node) {
  const held = unwrapped(expressionOf(attribute));
  return held?.type === "ObjectExpression"
    ? (held.properties ?? []).flatMap((property) => keyOf(property) ?? [])
    : [];
}

export const textContrast = ratcheted(
  {
    appearances: option<string[]>({
      items: { enum: ["light", "dark"], type: "string" },
      type: "array",
    })(["light", "dark"]),
    functions: list(CLASS_FUNCTIONS),
    level: option<string>({ enum: ["APCA", "AA", "AAA"], type: "string" })(
      "APCA",
    ),
    strict: boolean(false),
    theme: list(),
  },
  ({ file, isTest, options, project, report, source }): Visitor => {
    if (isTest) {
      return {};
    }
    const path = join(project.root, file);
    const [major = 0, minor = 0] = tailwindVersion(path) ?? [];
    const general = modelFor(
      project,
      options.theme,
      major * 1000 + minor,
      file,
    );
    const model = general && trustedModel(general, path);
    if (!model) {
      return {};
    }
    const reading: Reading = {
      functions: new Set(options.functions.filter((name) => name !== "cva")),
      level: options.level,
      model,
      openings: [],
      resolved: new Map(),
      source,
      strict: options.strict,
      styled: new Set(),
      tests: new Map(),
      written: options.functions,
    };
    const reported = new Set<string>();

    const inspect = (opening: Node, attribute: Node) => {
      const element = opening.parent;
      if (
        !element ||
        hasClassList(opening) ||
        isDisabled(opening) ||
        spreadMayReplaceClass(opening) ||
        isCovered(reading, element)
      ) {
        return;
      }
      const walk = walkOf(reading);
      const parts = partsOf(walk, valueNode(attribute));
      if (walk.unreadable) {
        return;
      }
      const typography =
        reading.level === "APCA" && !reading.strict
          ? null
          : typeOfText(reading, parts, opening);
      const forced = forcedOf(reading, opening);
      for (const state of statesOf(reading, parts, walk.facts)) {
        const rendering = { facts: state.facts, reading };
        if (state.exempt || !rendersText(rendering, element)) continue;
        const paints = paintsOf(model, state.tokens);
        if (!paints) {
          continue;
        }
        const changes =
          paints.interactions.size &&
          rendersText({ ...rendering, interacting: true }, element)
            ? [...paints.interactions.values()]
            : [];
        const attempted = (["light", "dark"] as const).filter(
          (appearance) =>
            options.appearances.includes(appearance) &&
            (forced === null || forced === appearance) &&
            (appearance === "light" ||
              model.dark ||
              paints.dark.text.length + paints.dark.bg.length > 0 ||
              changes.some(
                ({ dark }) => dark.text.length + dark.bg.length > 0,
              )),
        );
        const measurePairs = (pairs: ReturnType<typeof pairsOf>) =>
          attempted.flatMap((appearance) => {
            const pair = pairs[appearance];
            const found = pair && measure(reading, pair, appearance);
            return found ? [found] : [];
          });
        const measured = measurePairs(pairsOf(paints, walk.merged));
        const reports = reportsOf(
          reading,
          measured,
          attempted.length,
          typography,
        );
        for (const change of changes) {
          const active = measurePairs(
            interactionPairs(paints, change, walk.merged),
          );
          reports.push(
            ...reportsOf(
              reading,
              active,
              attempted.length,
              typography,
              measured,
            ),
          );
        }
        for (const { message, node } of reports) {
          const at = node ?? attribute;
          const key = `${at.range?.join(":")}\n${message}`;
          if (!reported.has(key)) {
            reported.add(key);
            report({ message, node: at });
          }
        }
      }
    };

    return {
      CallExpression(node) {
        const [first] = node.arguments ?? [];
        if (
          nameOf(node.callee?.property) === "setProperty" &&
          typeof first?.value === "string" &&
          first.value.startsWith("--")
        ) {
          reading.styled.add(first.value);
        }
      },
      JSXAttribute(node) {
        if (attributeName(node) === "style") {
          for (const key of stylesOf(node)) {
            if (key.startsWith("--")) {
              reading.styled.add(key);
            }
          }
        }
      },
      JSXOpeningElement(node) {
        const attribute = classAttribute(node);
        if (attribute) {
          reading.openings.push([node, attribute]);
        }
      },
      "Program:exit"() {
        for (const [opening, attribute] of reading.openings) {
          inspect(opening, attribute);
        }
      },
    };
  },
);
