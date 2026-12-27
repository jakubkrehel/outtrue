import { utilityOf, variantOf, variantsOf } from "../../lib/classes.ts";
import { type Color, encoded, luminance } from "../../lib/palette.ts";
import { type Reading } from "./conditions.ts";
import {
  type Check,
  checkOf,
  colorsOf,
  measure,
  type Measured,
  type Paint,
} from "./measure.ts";
import type { typeOfText } from "./render.ts";
import { type Appearance, type Model, rolesOf, type Side } from "./theme.ts";

function scoreText(
  reading: Reading,
  ratio: number,
  ceiling?: number,
  reverse = false,
) {
  const rounded =
    ceiling === undefined
      ? Math.floor(ratio * 100) / 100
      : Math.min(Math.round(ratio * 100) / 100, ceiling - 0.01);
  return reading.level === "APCA"
    ? `${reverse ? "-" : ""}${rounded.toFixed(2)} Lc`
    : `${rounded.toFixed(2)}:1`;
}

function distance(first: Color, second: Color) {
  return (["red", "green", "blue"] as const).reduce(
    (sum, channel) =>
      sum + (encoded(first[channel]) - encoded(second[channel])) ** 2,
    0,
  );
}

function rampOf(name: string) {
  return /^(.+)-\d+$/.exec(name)?.[1];
}

function stepsOf(model: Model, side: Side, ramp: string) {
  const steps = model.names[side].filter((each) => rampOf(each) === ramp);
  const own = steps.filter((each) => model.own.has(each));
  return own.length > 0 ? own : steps;
}

function familyOf(model: Model, side: Side, name: string | null) {
  if (name === null) {
    return [];
  }
  const ramp = rampOf(name);
  if (ramp !== undefined) {
    return stepsOf(model, side, ramp).filter((each) => each !== name);
  }
  const namespaced = model.namespaced[side].includes(name);
  const pool = namespaced
    ? model.namespaced[side]
    : model.semantic.includes(name)
      ? model.semantic
      : [];
  const [head = "", ...rest] = name.split("-");
  if (rest.length === 0) {
    return namespaced
      ? pool.filter((each) => each !== name && !each.includes("-"))
      : [];
  }
  return pool.filter(
    (each) =>
      each !== name && (each.split("-")[0] === head || each === rest.join("-")),
  );
}

function pointerOf(model: Model, side: Side, name: string | null) {
  if (name === null || model.version === 3) {
    return null;
  }
  const key = [
    `--${side === "bg" ? "background" : "text"}-color-${name}`,
    `--color-${name}`,
  ].find((each) => model.declared.has(each));
  const [placed, ...others] = (key && model.declared.get(key)) || [];
  const [, step = ""] =
    /^var\(--color-([a-z][\w-]*-\d+)\)$/.exec(placed?.value ?? "") ?? [];
  const ramp = rampOf(step);
  return key &&
    others.length === 0 &&
    placed?.theme !== null &&
    ramp !== undefined &&
    model.names[side].includes(step)
    ? {
        key,
        step,
        steps: stepsOf(model, side, ramp).filter((each) => each !== step),
      }
    : null;
}

interface Candidate {
  paint: Paint;
  worst: number;
}

function candidateFor(
  reading: Reading,
  original: Paint,
  name: string,
  entries: Measured[],
  need: number,
  themeBackground: boolean,
): Candidate | null {
  const utility = utilityOf(original.written.text);
  const [, modifier = ""] =
    original.side === "text" ? (/(\/[^/[\]()]+)$/.exec(utility) ?? []) : [];
  const replacement = `${original.side}-${name}${modifier}`;
  const role = rolesOf(reading.model, replacement).find(
    (each) => each.kind === "color",
  );
  if (!role) {
    return null;
  }
  const paint: Paint = {
    alpha: role.alpha,
    name,
    side: original.side,
    value: role.value,
    written: {
      node: original.written.node,
      text: `${variantOf(original.written.text)}${replacement}`,
    },
  };
  let worst = Number.POSITIVE_INFINITY;
  for (const entry of entries) {
    const measured = measure(
      reading,
      { ...entry.pair, [original.side]: paint },
      entry.appearance,
    );
    if (
      !measured ||
      measured.worst < need ||
      (!themeBackground &&
        polarityOf(entry) !== 0 &&
        polarityOf(measured) !== polarityOf(entry))
    ) {
      return null;
    }
    worst = Math.min(worst, measured.worst);
  }
  return { paint, worst };
}

function polarityOf({ bg: [bg], text: [text], pair }: Measured) {
  const gap = text && bg ? luminance(text) - luminance(bg) : 0;
  if (Math.abs(gap) >= 1e-6) return Math.sign(gap);
  // A tie on white or black still tells us which way the label should read.
  return pair.text.name === "white" ? 1 : pair.text.name === "black" ? -1 : 0;
}

function sameColors(first: Color[], second: Color[]) {
  return (
    first.length === second.length &&
    first.every(
      (color, index) =>
        color.alpha === second[index]?.alpha &&
        distance(color, second[index] ?? color) < 1e-9,
    )
  );
}

function nearest(
  reading: Reading,
  original: Paint,
  names: string[],
  entries: Measured[],
  need: number,
  switched?: Appearance,
) {
  const appearance = switched ?? entries[0]?.appearance ?? "light";
  const target = colorsOf(reading, original, appearance)?.[0];
  if (!target) {
    return null;
  }
  const ranked = names
    .map((name) => {
      const role = rolesOf(reading.model, `${original.side}-${name}`).find(
        (each) => each.kind === "color",
      );
      const color = role
        ? colorsOf(
            reading,
            { alpha: original.alpha, value: role.value },
            appearance,
          )?.[0]
        : undefined;
      return {
        away: color ? distance(color, target) : Number.POSITIVE_INFINITY,
        name,
      };
    })
    .filter(({ away }) => Number.isFinite(away))
    .toSorted((first, second) => first.away - second.away);
  for (const { name } of ranked) {
    const found = candidateFor(
      reading,
      original,
      name,
      entries,
      need,
      switched !== undefined && original.side === "bg",
    );
    if (found) {
      return found;
    }
  }
  return null;
}

function switching(reading: Reading, side: Side) {
  return reading.model.names[side].filter((name) => {
    const role = rolesOf(reading.model, `${side}-${name}`).find(
      (each) => each.kind === "color",
    );
    if (!role) {
      return false;
    }
    const paint = { alpha: 1, value: role.value };
    const light = colorsOf(reading, paint, "light");
    const dark = colorsOf(reading, paint, "dark");
    return light !== null && dark !== null && !sameColors(light, dark);
  });
}

function suggestionOf(
  reading: Reading,
  first: Measured,
  failing: Measured[],
  measured: Measured[],
  checks: Check[],
  need: number,
) {
  const result = (score: number) =>
    reading.level === "APCA"
      ? `a magnitude of ${scoreText(reading, score)}`
      : scoreText(reading, score);
  const { pair } = first;
  const using = (side: Side) =>
    measured.filter((entry) => entry.pair[side].written === pair[side].written);
  // A shared utility can still paint the label in other states and branches.
  const find = (
    side: Side,
    names: string[],
    entries = using(side),
    switched?: Appearance,
  ) => {
    const affected = checks
      .flatMap((check) => check.measured)
      .filter(
        (entry) =>
          entry.pair[side].written === pair[side].written &&
          entries.some((local) => local.appearance === entry.appearance),
      );
    return nearest(reading, pair[side], names, affected, need, switched);
  };
  const other = measured.find(
    (entry) =>
      entry.appearance !== first.appearance &&
      entry.pair.text.written === pair.text.written &&
      entry.pair.bg.written === pair.bg.written,
  );
  if (failing.length === 1 && other) {
    const textChanges = !sameColors(first.text, other.text);
    if (textChanges === sameColors(first.bg, other.bg)) {
      const side: Side = textChanges ? "bg" : "text";
      const found = find(
        side,
        switching(reading, side),
        using(side),
        other.appearance,
      );
      if (found) {
        return ` ${found.paint.written.text} changes with the theme and measures ${result(found.worst)}.`;
      }
    }
  }
  const [text, bg] = [first.text[0], first.bg[0]];
  const lighter =
    pair.text.name === "white" ||
    (text && bg && luminance(text) > luminance(bg));
  const sides: Side[] =
    lighter || pair.text.name === "black" ? ["bg", "text"] : ["text", "bg"];
  const on = (side: Side) =>
    side === "text" ? ` on ${pair.bg.written.text}` : "";
  for (const side of sides) {
    const family = familyOf(reading.model, side, pair[side].name);
    const found = find(side, family);
    if (found) {
      return ` ${found.paint.written.text} measures ${result(found.worst)}${on(side)}.`;
    }
    const shared =
      failing.length < using(side).length &&
      variantsOf(pair[side].written.text).length === 0;
    const scoped = shared ? find(side, family, failing) : null;
    if (scoped) {
      const utility = utilityOf(scoped.paint.written.text);
      const darkFailing = using(side).filter(
        (entry) => entry.appearance === "dark" && entry.best < need,
      );
      const darkFix =
        darkFailing.length > 0 ? find(side, family, darkFailing) : null;
      const written =
        first.appearance === "light"
          ? `${utility} dark:${utilityOf((darkFix?.paint ?? pair[side]).written.text)}`
          : `dark:${utility}`;
      return ` ${written} measures ${result(scoped.worst)}${on(side)}.`;
    }
  }
  for (const side of sides) {
    const pointer = pointerOf(reading.model, side, pair[side].name);
    const found = pointer && find(side, pointer.steps);
    if (pointer && found) {
      return ` ${pointer.key} points at --color-${pointer.step}, and --color-${found.paint.name} measures ${result(found.worst)}${on(side)}.`;
    }
  }
  if (reading.level === "APCA" && pair.text.alpha === 1) {
    if (pair.text.name === "white")
      return ` Keep ${pair.text.written.text} and use a darker background.`;
    if (pair.text.name === "black")
      return ` Keep ${pair.text.written.text} and use a lighter background.`;
  }
  return lighter
    ? " Use a lighter text color or a darker background."
    : " Use a darker text color or a lighter background.";
}

type Typography = ReturnType<typeof typeOfText>;

// Outtrue warning floors, not APCA conformance criteria. Avoid guessing a
// reading size for headings and styles the static analysis cannot resolve.
function apcaFloor(type: Typography) {
  if (!type || type.size >= 36 || (type.size >= 24 && type.weight >= 700)) {
    return 30;
  }
  if (
    type.large ||
    (type.control &&
      (type.size >= 16 || (type.size >= 14 && type.weight >= 500)))
  ) {
    return 45;
  }
  // Allow a 5 Lc margin around 60 for borderline body copy.
  return 55;
}

const darkOnly = (name: string) => `dark:${name}`;
const visibleOnly = (name: string) =>
  name.replace(/(^|:)focus:/, "$1focus-visible:");

function interactionSuggestion(
  reading: Reading,
  checks: Check[],
  first: Measured,
  need: number,
) {
  const changes = new Set(
    [first.pair.text.written, first.pair.bg.written].filter(({ text }) =>
      variantsOf(text).some((part) => part !== "dark"),
    ),
  );
  const names = [...changes].map(({ text }) => text);
  // Removing a hover background can expose a different dark:hover label.
  // Re-run the cascade with the proposed edit, including focus-visible.
  function safe(replace: (name: string) => string | null) {
    return checks.every((check) => {
      const affected = check.measured.some(
        ({ pair }) =>
          changes.has(pair.text.written) || changes.has(pair.bg.written),
      );
      if (!affected) return true;
      const tokens = check.tokens.flatMap((token) => {
        if (!changes.has(token)) return [token];
        const text = replace(token.text);
        return text ? [{ ...token, text }] : [];
      });
      const next = checkOf(reading, { ...check, tokens });
      return check.appearances.every((appearance) =>
        next?.measured.some(
          (entry) => entry.appearance === appearance && entry.worst >= need,
        ),
      );
    });
  }
  if (safe(() => null))
    return ` Remove ${names.join(" and ")} to keep the resting colors.`;
  if (first.appearance === "light" && safe(darkOnly))
    return ` Replace ${names.join(" and ")} with ${names.map(darkOnly).join(" and ")} to keep the resting colors in the light theme.`;
  if (
    names.every((name) => variantsOf(name).includes("focus")) &&
    safe(visibleOnly)
  )
    return ` Replace ${names.join(" and ")} with ${names.map(visibleOnly).join(" and ")} to preserve the focus-visible colors.`;
  return ` Use the resting text and background colors in the ${first.appearance} theme.`;
}

export function reportsOf(
  reading: Reading,
  checks: Check[],
  typography: Typography,
) {
  return checks.flatMap((check) =>
    reportsFor(reading, check, checks, typography),
  );
}

function reportsFor(
  reading: Reading,
  check: Check,
  checks: Check[],
  typography: Typography,
) {
  const { measured, resting, appearances, state } = check;
  const large = typography?.large ?? null;
  const perceptual = reading.level === "APCA";
  const aaa = reading.level === "AAA";
  const normal = aaa ? 7 : 4.5;
  const big = aaa ? 4.5 : 3;
  const need = perceptual
    ? reading.strict && state === "rest"
      ? apcaFloor(typography)
      : 30
    : large === false
      ? normal
      : big;
  const target = !typography && !perceptual ? normal : need;
  const needs = `${large === null ? "even large text" : large ? "large text" : "text"} needs${aaa ? " at AAA" : ""}`;
  const limit = perceptual
    ? `Outtrue’s APCA warning threshold of ${need} Lc in magnitude`
    : `the ${need}:1 that ${needs}`;
  const format = (entry: Measured) =>
    scoreText(reading, entry.best, need, entry.reverse);
  const failing = measured.filter(
    ({ best, appearance }) =>
      best < need &&
      (state === "rest" ||
        resting.some(
          (entry) => entry.appearance === appearance && entry.worst >= need,
        )),
  );
  // At most one pair per appearance. Combine identical diagnostics across themes.
  const [light, dark] = failing;
  if (!light) {
    return [];
  }
  const shared =
    dark &&
    light.pair.text.written.text === dark.pair.text.written.text &&
    light.pair.bg.written.text === dark.pair.bg.written.text;
  const groups = shared ? [failing] : failing.map((entry) => [entry]);
  return groups.flatMap((group) => {
    const [first, second] = group;
    if (!first) {
      return [];
    }
    const { pair } = first;
    const ratio = format(first);
    const qualifier =
      appearances.length < 2 || (second && format(second) === ratio)
        ? ""
        : second
          ? ` in the light theme and ${format(second)} in the dark theme`
          : ` in the ${first.appearance} theme`;
    const other = measured.find(
      (entry) =>
        entry !== first &&
        entry.pair.text.written === pair.text.written &&
        entry.pair.bg.written === pair.bg.written,
    );
    const textChanges = other && !sameColors(first.text, other.text);
    const bgChanges = other && !sameColors(first.bg, other.bg);
    const because =
      !second && other && textChanges !== bgChanges
        ? `, because ${textChanges ? pair.text.written.text : pair.bg.written.text} changes with the theme and ${textChanges ? pair.bg.written.text : pair.text.written.text} does not`
        : "";
    const suggestion =
      state !== "rest"
        ? interactionSuggestion(reading, checks, first, need)
        : suggestionOf(reading, first, group, measured, checks, target);
    return [
      {
        message: `${pair.text.written.text} on ${pair.bg.written.text} measures ${ratio}${qualifier}, under ${limit}${because}.${suggestion}`,
        node:
          pair.text.written.node === pair.bg.written.node
            ? pair.text.written.node
            : null,
      },
    ];
  });
}
