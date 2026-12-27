import { utilityOf, variantsOf } from "../../lib/classes.ts";
import { revealsHidden } from "../../lib/flex.ts";
import {
  type Color,
  contrast,
  encoded,
  parseColor,
} from "../../lib/palette.ts";
import { type Reading, type Written } from "./conditions.ts";
import {
  type Appearance,
  expand,
  type Model,
  placedRoles,
  runtimeValues,
  type Side,
} from "./theme.ts";

export interface Paint {
  alpha: number;
  name: string | null;
  side: Side;
  value: string;
  written: Written;
}

export function colorsOf(
  reading: Reading,
  paint: Pick<Paint, "alpha" | "value">,
  appearance: Appearance,
) {
  const key = `${appearance}\n${paint.value}`;
  if (!reading.resolved.has(key)) {
    const values = expand(
      paint.value,
      (name) => runtimeValues(reading.model, name, appearance, reading.styled),
      reading.model.fixedScheme ?? appearance,
    );
    const colors = values?.map(parseColor) ?? null;
    reading.resolved.set(
      key,
      colors?.every((color): color is Color => color !== null) ? colors : null,
    );
  }
  return (
    reading.resolved.get(key)?.map(({ alpha, blue, green, red }) => ({
      alpha: alpha * paint.alpha,
      blue,
      green,
      red,
    })) ?? null
  );
}

interface Paints {
  bg: Paint[];
  quiet: boolean;
  text: Paint[];
  textAlpha: number;
}

export function staysHidden(tokens: string[]) {
  return (
    tokens.some(
      (token) =>
        utilityOf(token) === "hidden" && variantsOf(token).length === 0,
    ) && !revealsHidden(tokens, "hidden")
  );
}

function empty(): Paints {
  return { bg: [], quiet: false, text: [], textAlpha: 1 };
}

interface Layers {
  base: Paints;
  dark: Paints;
}

export function paintsOf(model: Model, tokens: Written[]) {
  if (staysHidden(tokens.map(({ text }) => text))) return null;
  const base = empty();
  const dark = empty();
  const interactions = new Map<string, Layers>();
  let uncertain = false;
  for (const written of tokens) {
    const {
      overlay,
      interaction,
      base: plain,
      dark: themed,
      responsive,
    } = placedRoles(model, written.text);
    if (overlay) return null;
    const utility = utilityOf(written.text);
    if (
      responsive.some(
        (role) => role.kind === "color" || role.kind === "quiet",
      ) ||
      /(?:^|:)!|!$/.test(written.text) ||
      (!interaction &&
        /(?:^|:)(?:hover|focus|focus-visible|active):/.test(written.text) &&
        /^(?:bg-|text-|opacity-|hidden$)/.test(utility))
    )
      uncertain = true;
    let target = themed.length ? dark : base;
    let roles = themed.length ? themed : plain;
    if (interaction) {
      const { state } = interaction;
      const layers = interactions.get(state) ?? {
        base: empty(),
        dark: empty(),
      };
      interactions.set(state, layers);
      target = interaction.dark ? layers.dark : layers.base;
      roles = interaction.roles;
      if (utility === "hidden" || roles.some((role) => role.kind === "alpha"))
        target.quiet = true;
    }
    for (const role of roles) {
      if (role.kind === "quiet") {
        target.quiet = true;
      } else if (role.kind === "alpha") {
        target.textAlpha = role.alpha;
      } else if (role.kind === "color") {
        target[role.side].push({
          alpha: role.alpha,
          name: role.name,
          side: role.side,
          value: role.value,
          written,
        });
      }
    }
  }
  if (uncertain) interactions.clear();
  // A focus-visible element is also focused. Don't guess which change wins.
  if (interactions.has("focus")) interactions.delete("focus-visible");
  return { base, dark, interactions };
}

function single(paints: Paint[], merged: boolean) {
  if (paints.length === 0) {
    return undefined;
  }
  return merged || new Set(paints.map(({ written }) => written.text)).size === 1
    ? paints.at(-1)
    : null;
}

interface Pair {
  bg: Paint;
  text: Paint;
}

function withAlpha(paint: Paint, alpha: number): Paint {
  return alpha === 1 ? paint : { ...paint, alpha: paint.alpha * alpha };
}

function unchanged(override: Paint | null | undefined, paint?: Paint) {
  return override &&
    paint &&
    variantsOf(override.written.text).length === 1 &&
    utilityOf(override.written.text) === utilityOf(paint.written.text)
    ? paint
    : override;
}

export function pairsOf(
  { base, dark }: Layers,
  merged: boolean,
): Partial<Record<Appearance, Pair>> {
  const text = single(base.text, merged);
  const bg = single(base.bg, merged);
  if (text === null || bg === null || base.quiet) {
    return {};
  }
  const darkText = unchanged(single(dark.text, merged), text);
  const darkBg = unchanged(single(dark.bg, merged), bg);
  const shownText = darkText ?? text;
  const shownBg = darkBg ?? bg;
  return {
    ...(text && bg && { light: { bg, text: withAlpha(text, base.textAlpha) } }),
    ...(darkText !== null &&
      darkBg !== null &&
      !dark.quiet &&
      shownText &&
      shownBg && {
        dark: {
          bg: shownBg,
          text: withAlpha(
            shownText,
            dark.textAlpha === 1 ? base.textAlpha : dark.textAlpha,
          ),
        },
      }),
  };
}

function appliedTo(rest: Paints, change: Paints): Paints {
  return {
    bg: change.bg.length ? change.bg : rest.bg,
    text: change.text.length ? change.text : rest.text,
    quiet: rest.quiet || change.quiet,
    textAlpha: change.textAlpha === 1 ? rest.textAlpha : change.textAlpha,
  };
}

export function interactionPairs(
  rest: Layers,
  change: Layers,
  merged: boolean,
) {
  const base = appliedTo(rest.base, change.base);
  const dark = appliedTo(rest.dark, change.dark);
  // A plain hover color and a dark color can both apply in the dark theme.
  // Only a dark:hover override makes their precedence unambiguous.
  for (const side of ["text", "bg"] as const) {
    if (
      change.base[side].length &&
      rest.dark[side].length &&
      !change.dark[side].length
    )
      dark.quiet = true;
  }
  return pairsOf({ base, dark }, merged);
}

// APCA 0.0.98G-4g, sRGB. Composite translucent glyphs before applying
// APCA's display exponent, which differs from WCAG's linearization.
function channel(value: number) {
  return encoded(Math.min(1, Math.max(0, value)));
}

function brightness(color: Color, under: Color) {
  const power = (key: "red" | "green" | "blue") =>
    (channel(color[key]) * color.alpha +
      channel(under[key]) * (1 - color.alpha)) **
    2.4;
  const y =
    0.2126729 * power("red") +
    0.7151522 * power("green") +
    0.072175 * power("blue");
  return y < 0.022 ? y + (0.022 - y) ** (1414 / 1000) : y;
}

function apca(text: Color, background: Color) {
  const ink = brightness(text, background);
  const paper = brightness(background, background);
  const difference =
    paper > ink ? paper ** 0.56 - ink ** 0.57 : paper ** 0.65 - ink ** 0.62;
  const score = 1.14 * difference;
  return Math.abs(score) < 0.1 ? 0 : (score - Math.sign(score) * 0.027) * 100;
}

export interface Measured {
  appearance: Appearance;
  best: number;
  reverse?: boolean;
  bg: Color[];
  pair: Pair;
  text: Color[];
  worst: number;
}

export function measure(
  reading: Reading,
  pair: Pair,
  appearance: Appearance,
): Measured | null {
  const text = colorsOf(reading, pair.text, appearance);
  const bg = colorsOf(reading, pair.bg, appearance);
  if (!text || !bg || bg.some(({ alpha }) => alpha < 0.999)) {
    return null;
  }
  if (reading.level === "APCA") {
    const scores = text.flatMap((shown) =>
      bg.map((under) => apca(shown, under)),
    );
    const best = scores.reduce(
      (a, b) => (Math.abs(a) >= Math.abs(b) ? a : b),
      0,
    );
    return {
      appearance,
      best: Math.abs(best),
      bg,
      pair,
      text,
      reverse: best < 0,
      worst: Math.min(...scores.map(Math.abs)),
    };
  }
  const ratios = text.flatMap((shown) =>
    bg.map((under) => contrast(shown, under)),
  );
  return {
    appearance,
    best: Math.max(...ratios.map(({ high }) => high)),
    bg,
    pair,
    text,
    worst: Math.min(...ratios.map(({ low }) => low)),
  };
}
