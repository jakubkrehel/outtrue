import { utilityOf, variantOf, variantsOf } from "../../lib/classes.ts";
import { type Color, encoded, luminance } from "../../lib/palette.ts";
import { type Reading } from "./conditions.ts";
import { colorsOf, measure, type Measured, type Paint } from "./measure.ts";
import { type Appearance, type Model, rolesOf, type Side } from "./theme.ts";

function ratioText(ratio: number, ceiling?: number) {
  const rounded =
    ceiling === undefined
      ? Math.floor(ratio * 100) / 100
      : Math.min(Math.round(ratio * 100) / 100, ceiling - 0.01);
  return rounded.toFixed(2);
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
  flips: boolean,
): Candidate | null {
  const utility = utilityOf(original.written.text);
  const [, modifier = ""] =
    original.side === "text" ? (/(\/[^/[\]()]+)$/.exec(utility) ?? []) : [];
  const replacement = `${original.side}-${name}${modifier}`;
  const role = rolesOf(reading.model, replacement).find(
    (each) => each.kind === "color",
  );
  if (role?.kind !== "color") {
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
      (!flips &&
        polarityOf(entry) !== 0 &&
        polarityOf(measured) !== polarityOf(entry))
    ) {
      return null;
    }
    worst = Math.min(worst, measured.worst);
  }
  return { paint, worst };
}

function polarityOf({ bg: [bg], text: [text] }: Measured) {
  const gap = text && bg ? luminance(text) - luminance(bg) : 0;
  return Math.abs(gap) < 1e-6 ? 0 : Math.sign(gap);
}

function sameColors(first: Color[], second: Color[]) {
  return (
    first.length === second.length &&
    first.every(
      (color, index) => distance(color, second[index] ?? color) < 1e-9,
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
      const color =
        role?.kind === "color"
          ? colorsOf(
              reading,
              { ...original, alpha: original.alpha, value: role.value },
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
      switched !== undefined,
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
    if (role?.kind !== "color") {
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
  failing: Measured[],
  measured: Measured[],
  need: number,
) {
  const [first] = failing;
  if (!first) {
    return "";
  }
  const { pair } = first;
  const using = (side: Side) =>
    measured.filter((entry) => entry.pair[side].written === pair[side].written);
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
      const found = nearest(
        reading,
        pair[side],
        switching(reading, side),
        using(side),
        need,
        other.appearance,
      );
      if (found) {
        return ` ${found.paint.written.text} changes with the theme and measures ${ratioText(found.worst)}:1.`;
      }
    }
  }
  const [text, bg] = [first.text[0], first.bg[0]];
  const lighter = text && bg ? luminance(text) > luminance(bg) : false;
  const sides: Side[] =
    lighter || pair.text.name === "white" || pair.text.name === "black"
      ? ["bg", "text"]
      : ["text", "bg"];
  const on = (side: Side) =>
    side === "text" ? ` on ${pair.bg.written.text}` : "";
  for (const side of sides) {
    const family = familyOf(reading.model, side, pair[side].name);
    const found = nearest(reading, pair[side], family, using(side), need);
    if (found) {
      return ` ${found.paint.written.text} measures ${ratioText(found.worst)}:1${on(side)}.`;
    }
    const shared =
      failing.length < using(side).length &&
      variantsOf(pair[side].written.text).length === 0;
    const scoped = shared
      ? nearest(reading, pair[side], family, failing, need)
      : null;
    if (scoped) {
      const utility = utilityOf(scoped.paint.written.text);
      const darkFailing = using(side).filter(
        (entry) => entry.appearance === "dark" && entry.best < need,
      );
      const darkFix =
        darkFailing.length > 0
          ? nearest(reading, pair[side], family, darkFailing, need)
          : null;
      const written =
        first.appearance === "light"
          ? `${utility} dark:${utilityOf((darkFix?.paint ?? pair[side]).written.text)}`
          : `dark:${utility}`;
      return ` ${written} measures ${ratioText(scoped.worst)}:1${on(side)}.`;
    }
  }
  for (const side of sides) {
    const pointer = pointerOf(reading.model, side, pair[side].name);
    const found =
      pointer && nearest(reading, pair[side], pointer.steps, using(side), need);
    if (pointer && found) {
      return ` ${pointer.key} points at --color-${pointer.step}, and --color-${found.paint.name} measures ${ratioText(found.worst)}:1${on(side)}.`;
    }
  }
  return lighter
    ? " Use a lighter text color or a darker background."
    : " Use a darker text color or a lighter background.";
}

export function reportsOf(
  reading: Reading,
  measured: Measured[],
  attempted: number,
  large: boolean | null,
) {
  const aaa = reading.level === "AAA";
  const need = aaa ? (large === false ? 7 : 4.5) : large === false ? 4.5 : 3;
  const needs = `${large === null ? "even large text" : large ? "large text" : "text"} needs${aaa ? " at AAA" : ""}`;
  const failing = measured.filter(({ best }) => best < need);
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
    const ratio = ratioText(first.best, need);
    const qualifier =
      attempted < 2 || (second && ratioText(second.best, need) === ratio)
        ? ""
        : second
          ? ` in the light theme and ${ratioText(second.best, need)}:1 in the dark theme`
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
    return [
      {
        message: `${pair.text.written.text} on ${pair.bg.written.text} measures ${ratio}:1${qualifier}, under the ${need}:1 that ${needs}${because}.${suggestionOf(reading, group, measured, large === null ? (aaa ? 7 : 4.5) : need)}`,
        node:
          pair.text.written.node === pair.bg.written.node
            ? pair.text.written.node
            : null,
      },
    ];
  });
}
