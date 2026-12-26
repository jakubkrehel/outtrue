import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/minmax-fr-tracks";

const page = (body: string) =>
  `export default function Fixture(props: { columns: number; children?: React.ReactNode; items: string[]; title?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

const grows = (token: string, tracks: string, written: string) =>
  `${token} lets ${tracks}, so a long word or URL pushes the grid past its container. Write ${written}.`;

test("reports a bare fr track in an arbitrary grid template", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="grid grid-cols-[auto_1fr] gap-3"><span>Name</span><p>{props.children}</p></div>',
        '<div className="grid md:grid-cols-[18rem_1fr]"><aside /><main>{props.children}</main></div>',
        '<div className="grid grid-cols-[1.5fr_1fr] gap-4"><span>{props.title}</span></div>',
        '<div className="grid grid-cols-[1fr_1fr]"><span>{props.title}</span></div>',
        '<div className="grid grid-cols-[repeat(3,1fr)]"><span>{props.title}</span></div>',
        '<div className="grid grid-cols-[repeat(var(--cols),1fr)]"><span>{props.title}</span></div>',
        '<div className="grid [grid-template-columns:200px_1fr]"><span>Label</span><span>{props.title}</span></div>',
        '<div className="grid grid-cols-[[full-start]_1fr_[full-end]]"><span>{props.title}</span></div>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    grows(
      "grid-cols-[auto_1fr]",
      "the 1fr track grow to fit its content",
      "grid-cols-[auto_minmax(0,1fr)]",
    ),
    grows(
      "md:grid-cols-[18rem_1fr]",
      "the 1fr track grow to fit its content",
      "md:grid-cols-[18rem_minmax(0,1fr)]",
    ),
    grows(
      "grid-cols-[1.5fr_1fr]",
      "the 1.5fr and 1fr tracks grow to fit their content",
      "grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]",
    ),
    grows(
      "grid-cols-[1fr_1fr]",
      "each 1fr track grow to fit its content",
      "grid-cols-2, which sizes each track minmax(0,1fr)",
    ),
    grows(
      "grid-cols-[repeat(3,1fr)]",
      "the 1fr track grow to fit its content",
      "grid-cols-3, which sizes each track minmax(0,1fr)",
    ),
    grows(
      "grid-cols-[repeat(var(--cols),1fr)]",
      "the 1fr track grow to fit its content",
      "grid-cols-[repeat(var(--cols),minmax(0,1fr))]",
    ),
    grows(
      "[grid-template-columns:200px_1fr]",
      "the 1fr track grow to fit its content",
      "[grid-template-columns:200px_minmax(0,1fr)]",
    ),
    grows(
      "grid-cols-[[full-start]_1fr_[full-end]]",
      "the 1fr track grow to fit its content",
      "grid-cols-[[full-start]_minmax(0,1fr)_[full-end]]",
    ),
  ]);
});

test("reports a bare fr track in a style", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="grid" style={{ gridTemplateColumns: "1fr 1fr" }}><span>{props.title}</span></div>',
        '<div className="grid" style={{ gridTemplateColumns: `repeat(${props.columns}, 1fr)` }}><span>{props.title}</span></div>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    'gridTemplateColumns: "1fr 1fr" lets each 1fr track grow to fit its content, so a long word or URL pushes the grid past its container. Write "minmax(0, 1fr) minmax(0, 1fr)".',
    "gridTemplateColumns: `repeat(${props.columns}, 1fr)` lets the 1fr track grow to fit its content, so a long word or URL pushes the grid past its container. Write `repeat(${props.columns}, minmax(0, 1fr))`.",
  ]);
});

test("leaves tracks that can shrink, rows and grids that scroll on purpose", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="grid grid-cols-3"><span>{props.title}</span></div>',
        '<div className="grid grid-cols-[auto_minmax(0,1fr)]"><span>{props.title}</span></div>',
        '<div className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))]"><span>{props.title}</span></div>',
        '<div className="grid h-dvh grid-rows-[auto_1fr_auto]"><span>Label</span><span>{props.title}</span></div>',
        '<div className="overflow-x-auto"><div className="grid min-w-[640px] grid-cols-[200px_1fr_1fr]"><span>Label</span><span>{props.title}</span></div></div>',
        '<div className="grid w-max grid-cols-[200px_1fr]"><span>Label</span><span>{props.title}</span></div>',
        '<div className="grid grid-cols-(--cols)"><span>{props.title}</span></div>',
        '<div className="grid grid-cols-subgrid"><span>{props.title}</span></div>',
        '<div className="grid grid-cols-[var(--cols)]"><span>{props.title}</span></div>',
        '<div className="grid grid-cols-[200px_fit-content(1fr)]"><span>{props.title}</span></div>',
        '<div className="grid grid-cols-[1fr,auto]"><span>{props.title}</span></div>',
        '<div style={{ gridTemplateColumns: "minmax(0, 1fr) auto" }}><span>{props.title}</span></div>',
        '<div className="overflow-x-auto"><div style={{ gridTemplateColumns: "200px 1fr" }}><span>{props.title}</span></div></div>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves a grid whose item already lets its track shrink", () => {
  const protectedItems = [
    '<div className="grid" style={{ gridTemplateColumns: "1fr 1fr" }}><><span>Name</span><span className="overflow-hidden">{props.title}</span></></div>',
    '<dl className="grid grid-cols-[1fr_1fr]">{props.items.map((item) => <dd key={item} className="min-w-0">{item}</dd>)}</dl>',
    '<div className="grid grid-cols-[1fr_1fr]">{props.items.map((item) => { const label = item.trim(); return <p key={item} className="truncate">{label}</p>; })}</div>',
    '<div className="grid grid-cols-[1fr_1fr]"><span>Name</span>{props.title && <span className="truncate">{props.title}</span>}</div>',
    '<div className="grid grid-cols-[1fr_1fr]">{props.title ? <p className="line-clamp-2">{props.title}</p> : null}</div>',
  ];
  const unprotected = protectedItems.map((item) =>
    item.replace(
      / className="(?:overflow-hidden|min-w-0|truncate|line-clamp-2)"/,
      "",
    ),
  );
  const result = lint(rule, {
    [path]: page(
      [
        '<main className="grid md:grid-cols-[18rem_1fr]"><div className="max-w-72">{props.title}</div><div className="flex min-w-0 flex-col">{props.children}</div></main>',
        '<div className="grid grid-cols-[1fr_auto] items-center gap-2"><p className="truncate font-mono">{props.title}</p><button type="button">Copy</button></div>',
        '<div className="grid grid-cols-[auto_1fr] *:min-w-0"><span>Name</span><span>{props.title}</span></div>',
        ...protectedItems,
      ].join("\n      "),
    ),
    "src/control.tsx": page(unprotected.join("\n")),
  });

  expect(result[path]).toHaveLength(0);
  expect(result["src/control.tsx"]).toHaveLength(protectedItems.length);
});

test("reads commas between tracks as Tailwind 3 does", () => {
  const project = {
    "package.json": JSON.stringify({
      devDependencies: { tailwindcss: "^3.4.4" },
    }),
  };
  const result = lint(rule, {
    ...project,
    [path]: page(
      '<div className="grid grid-cols-[1fr,auto]"><span>{props.title}</span></div>',
    ),
  });

  expect(result[path]).toStrictEqual([
    grows(
      "grid-cols-[1fr,auto]",
      "the 1fr track grow to fit its content",
      "grid-cols-[minmax(0,1fr),auto]",
    ),
  ]);
});

test("wraps the bare tracks in minmax", () => {
  const code = page(
    [
      '<div className="grid grid-cols-[auto_1fr] gap-3"><span>Label</span><span>{props.title}</span></div>',
      '<div className="grid grid-cols-[1fr_1fr]"><span>{props.title}</span></div>',
      '<div style={{ gridTemplateColumns: "1fr 200px" }}><span>{props.title}</span></div>',
      "<div style={{ gridTemplateColumns: `repeat(${props.columns}, 1fr)` }}><span>{props.title}</span></div>",
    ].join("\n      "),
  );

  expect(fixed(rule, code)).toBe(
    page(
      [
        '<div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3"><span>Label</span><span>{props.title}</span></div>',
        '<div className="grid grid-cols-2"><span>{props.title}</span></div>',
        '<div style={{ gridTemplateColumns: "minmax(0, 1fr) 200px" }}><span>{props.title}</span></div>',
        "<div style={{ gridTemplateColumns: `repeat(${props.columns}, minmax(0, 1fr))` }}><span>{props.title}</span></div>",
      ].join("\n      "),
    ),
  );
});

test("leaves JavaScript inside template substitutions alone", () => {
  const code = page(
    '<div style={{ gridTemplateColumns: `${props.title === "} 1fr {" ? "auto" : "max-content"}` }}><span>{props.title}</span></div>',
  );
  expect(lint(rule, { [path]: code })[path]).toStrictEqual([]);
  expect(fixed(rule, code)).toBe(code);
});

test("leaves empty grids, detached styles, swatches and text outside the flexible track", () => {
  const code =
    page(
      [
        '<div className="grid grid-cols-[auto_1fr]" />',
        '<div className="grid grid-cols-[auto_1fr]"><Icon /><div className="col-start-1">{props.title}</div></div>',
        '<div className="grid grid-cols-[auto_1fr]"><span>{props.title}</span><Icon /></div>',
        '<div className="grid grid-cols-[repeat(3,1fr)]">{props.items.map(item => <span key={item} className="size-full" />)}</div>',
        '<div style={{ gridTemplateColumns: "1fr 1fr" }}><span>A</span><span>B</span></div>',
        '<div className="grid grid-cols-[1fr_auto]"><span className="break-all">{props.title}</span><Icon /></div>',
        '<div className="grid grid-cols-[1fr_auto]"><span {...props}>{props.title}</span><Icon /></div>',
      ].join("\n"),
    ) +
    "export const gridStyle = { gridTemplateColumns: `repeat(${GRID}, 1fr)` };\n";
  expect(lint(rule, { [path]: code })[path]).toStrictEqual([]);
  expect(fixed(rule, code)).toBe(code);
});

test("keeps long URLs and mapped labels in scope", () => {
  const code = page(
    [
      '<div className="grid grid-cols-[auto_1fr]"><Icon /><div><a href="/">https://example.com/averylongslug</a></div></div>',
      '<div className="grid grid-cols-[repeat(3,1fr)]">{props.items.map(item => <span key={item}>{item}</span>)}</div>',
    ].join("\n"),
  );
  expect(lint(rule, { [path]: code })[path]).toHaveLength(2);
});

test("evaluates each shared grid and reports its constant once in either order", () => {
  const decorative = "<div className={grid}><i/><i/></div>";
  const content = "<div className={grid}><i/><p>{props.title}</p></div>";
  for (const grids of [
    [decorative, content, content],
    [content, content, decorative],
  ]) {
    const code =
      'const grid = "grid grid-cols-[auto_1fr]";\n' + page(grids.join("\n"));
    expect(lint(rule, { [path]: code })[path]).toHaveLength(1);
    expect(fixed(rule, code)).toBe(code);
  }
});
