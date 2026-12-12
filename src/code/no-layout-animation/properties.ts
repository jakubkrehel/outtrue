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

export const INSET = [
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

export const PROPERTIES: Record<string, string[]> = {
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

export const ROOTS: Record<string, string[]> = {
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

export const ROOT =
  /^(size|min-w|max-w|min-h|max-h|w|h|inset-x|inset-y|inset|top|right|bottom|left|start|end|gap-x|gap-y|gap|m[xytrblse]?|p[xytrblse]?)-(.+)$/;
