import { expect, test } from "vitest";

import { fixed, lint } from "./rule.test-utils.ts";

test("reports longhand classes", () => {
  const result = lint("prefer-shorthand", {
    "src/app/page.tsx":
      'export default function Fixture({ wide }: { wide: boolean }) {\n  return (\n    <div className={`flex ${wide ? "p-4" : "p-2"}`}>\n      <span className="h-4 w-4 h-screen z-[999]" />\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(3);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("Use size-4");

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("Use h-dvh");

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("Use z-999");
});

test("accepts the shorthands", () => {
  const result = lint("prefer-shorthand", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <span className="size-4 h-dvh z-10" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("turns each check off on its own", () => {
  const result = lint(
    "prefer-shorthand",
    {
      "src/app/page.tsx":
        'export default function Fixture() {\n  return (\n    <span className="h-4 w-4 h-screen z-[999]" />\n  );\n}\n',
    },
    { dvh: false, zIndex: false },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("Use size-4");
});

test("fixes a square and leaves the classes around it", () => {
  expect(
    fixed(
      "prefer-shorthand",
      'export default function Fixture() {\n  return <div className={cn("flex h-4 shrink-0 w-4 p-2", "md:w-6 md:h-6")} />;\n}\n',
    ),
  ).toContain('cn("flex shrink-0 size-4 p-2", "md:size-6")');
});

test("keeps the line breaks between the classes it fixes", () => {
  expect(
    fixed(
      "prefer-shorthand",
      'export default function Fixture() {\n  return <div className="flex w-4\n    p-2\n    h-4" />;\n}\n',
    ),
  ).toContain('className="flex size-4\n    p-2"');
});

test("skips matching names without a known size utility", () => {
  for (const classes of ["w-card h-card", "w-lh h-lh", "w-sm h-sm"]) {
    const code = `export default () => <div className="${classes}" />;`;
    expect(
      lint("prefer-shorthand", { "src/app/page.tsx": code })[
        "src/app/page.tsx"
      ],
    ).toStrictEqual([]);
    expect(fixed("prefer-shorthand", code)).toBe(code);
  }
});

test("reports matching dimensions without fixing conflicting classes", () => {
  for (const classes of ["size-8 w-4 h-4", "h-[36px] w-4 h-4"]) {
    const code = `export default function Fixture() {\n  return <div className="${classes}" />;\n}\n`;

    expect(fixed("prefer-shorthand", code)).toBe(code);

    expect(
      lint("prefer-shorthand", { "src/app/page.tsx": code })[
        "src/app/page.tsx"
      ]?.join("\n"),
    ).toContain("Use size-4");
  }
});

test("fixes each square independently", () => {
  const code =
    'export default () => <><div className="w-1/2 h-1/2"/><div className="w-[10px] h-[10px]"/><div className="w-full h-full"/><div className="w-0.5 h-0.5"/><div className="size-8 md:w-px md:h-px"/></>;';
  expect(fixed("prefer-shorthand", code)).toBe(
    'export default () => <><div className="size-1/2"/><div className="size-[10px]"/><div className="size-full"/><div className="size-0.5"/><div className="size-8 md:size-px"/></>;',
  );
});

test("leaves conflicting dimensions across clsx arguments", () => {
  const code =
    'export default () => <div className={clsx("w-4 h-4","size-8")} />;';
  expect(fixed("prefer-shorthand", code)).toBe(code);
  expect(
    lint("prefer-shorthand", { "src/app/page.tsx": code })[
      "src/app/page.tsx"
    ]?.[0],
  ).toContain("Use size-4");
});

test("preserves custom property names in class and style viewport fixes", () => {
  const code =
    'export default () => <div className="h-[var(--panel-100vh)]" style={{maxHeight:"var(--panel-100vh)",height:"var(--panel_100vh)"}} />;';
  expect(fixed("prefer-shorthand", code)).toBe(code);
});

test("recognizes negative bracketed z-indexes before fixing viewport heights", () => {
  const code =
    'export default () => <div className="fixed h-screen z-[-1]" style={{maxHeight:"100vh"}} />;';
  expect(
    fixed("prefer-shorthand", code, undefined, {
      "package.json": JSON.stringify({
        dependencies: { tailwindcss: "4.3.5" },
      }),
    }),
  ).toBe(code.replace("z-[-1]", "-z-1"));
});

test("fixes a z-index written in brackets to the bare step", () => {
  const code =
    'export default function Fixture() {\n  return <div className="z-[999] md:z-[-1] focus:z-[01] z-[calc(1+1)]" />;\n}\n';

  expect(
    lint("prefer-shorthand", { "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toStrictEqual([
    "z-[999] wraps a z-index in brackets. Use z-999.",
    "md:z-[-1] wraps a z-index in brackets. Use md:-z-1.",
    "focus:z-[01] wraps a z-index in brackets. Use focus:z-1.",
  ]);

  expect(fixed("prefer-shorthand", code)).toContain(
    'className="z-999 md:-z-1 focus:z-1 z-[calc(1+1)]"',
  );
});

const TAILWIND_4 = JSON.stringify({
  devDependencies: { tailwindcss: "^4.1.0" },
});

test("reports a full static viewport height and fixes it to the dynamic one", () => {
  const code =
    'export default function Fixture({ children }: { children: React.ReactNode }) {\n  return (\n    <main className="min-h-[100vh]">\n      <div className="h-[calc(100vh-64px)] overflow-y-auto" />\n      <div className="max-h-[calc(100vh_-_6rem)] overflow-auto" />\n      <section className="md:!h-screen size-[100vh]" />\n      <div style={{ minHeight: "100vh" }}>{children}</div>\n    </main>\n  );\n}\n';

  expect(
    lint("prefer-shorthand", {
      "package.json": TAILWIND_4,
      "src/app/page.tsx": code,
    })["src/app/page.tsx"],
  ).toStrictEqual([
    "min-h-[100vh] ignores mobile browser chrome. Use min-h-dvh.",
    "h-[calc(100vh-64px)] ignores mobile browser chrome. Use h-[calc(100dvh-64px)].",
    "max-h-[calc(100vh_-_6rem)] ignores mobile browser chrome. Use max-h-[calc(100dvh_-_6rem)].",
    "md:!h-screen ignores mobile browser chrome. Use md:!h-dvh.",
    "size-[100vh] ignores mobile browser chrome. Use size-dvh.",
    'minHeight: "100vh" ignores mobile browser chrome. Use minHeight: "100dvh".',
  ]);

  const result = fixed("prefer-shorthand", code, undefined, {
    "package.json": TAILWIND_4,
  });

  for (const written of [
    'className="min-h-dvh"',
    'className="h-[calc(100dvh-64px)] overflow-y-auto"',
    'className="max-h-[calc(100dvh_-_6rem)] overflow-auto"',
    'className="md:!h-dvh size-dvh"',
    'style={{ minHeight: "100dvh" }}',
  ]) {
    expect(result).toContain(written);
  }
});

test("leaves partial and dynamic heights, a decorative fixed layer and a working fallback", () => {
  const result = lint("prefer-shorthand", {
    "package.json": TAILWIND_4,
    "src/app/page.tsx":
      'import { cn } from "@/lib/utils";\n\nexport default function Fixture({ open }: { open: boolean }) {\n  return (\n    <>\n      <div className={cn("h-screen h-dvh")} />\n      <div className={cn("min-h-[100vh]", open && "min-h-[100dvh]")} />\n      <div className="max-h-[85vh] overflow-y-auto" />\n      <div className="h-[min(90vh,90vw)]" />\n      <div className="min-h-dvh h-[100svh] h-[1100vh]" />\n      <div className="pointer-events-none fixed inset-0 -z-10 h-[100vh] bg-[url(/grain.png)]" />\n      <div className="fixed inset-0 -z-10 h-screen" />\n      <div className="w-[100vw]" />\n      <div className="h-screen supports-[height:100dvh]:h-dvh" />\n      <div className="h-screen h-svh" />\n      <div className="min-h-[100vh] !min-h-[100dvh]" />\n      <div style={{ position: "fixed", pointerEvents: "none", height: "100vh" }} />\n      <div className="fixed -z-10" style={{ minHeight: "100vh" }} />\n      <div style={{ height: "50vh", width: "100vh" }} />\n    </>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports a static height that overrides the dynamic one beside it", () => {
  const code =
    'import { cn } from "@/lib/utils";\n\nexport default function Fixture() {\n  return (\n    <>\n      <div className="relative min-h-[100dvh] min-h-screen" />\n      <div className="h-screen h-dvh" />\n      <div className="min-h-[100vh] min-h-[100dvh]" />\n      <div className="h-svh !h-screen" />\n      <div className={cn("h-dvh", "h-screen")} />\n      <div className={cn("!h-screen h-dvh")} />\n    </>\n  );\n}\n';

  expect(
    lint("prefer-shorthand", {
      "package.json": TAILWIND_4,
      "src/app/page.tsx": code,
    })["src/app/page.tsx"],
  ).toStrictEqual([
    "min-h-screen ignores mobile browser chrome. Use min-h-dvh.",
    "h-screen ignores mobile browser chrome. Use h-dvh.",
    "min-h-[100vh] ignores mobile browser chrome. Use min-h-dvh.",
    "!h-screen ignores mobile browser chrome. Use !h-dvh.",
    "h-screen ignores mobile browser chrome. Use h-dvh.",
    "!h-screen ignores mobile browser chrome. Use !h-dvh.",
  ]);

  expect(
    fixed("prefer-shorthand", code, undefined, { "package.json": TAILWIND_4 }),
  ).toContain('className="relative min-h-[100dvh] min-h-dvh"');
});

test("names the dynamic height the Tailwind version has", () => {
  const code =
    'export default function Fixture() {\n  return <div className="h-screen min-h-[100vh] size-[100vh]" />;\n}\n';
  const run = (files: Record<string, string>) => ({
    fixed: fixed("prefer-shorthand", code, undefined, files),
    messages: lint("prefer-shorthand", { ...files, "src/app/page.tsx": code })[
      "src/app/page.tsx"
    ],
  });

  expect(
    run({
      "package.json": JSON.stringify({
        dependencies: { tailwindcss: "3.3.5" },
      }),
    }).fixed,
  ).toContain('className="h-[100dvh] min-h-[100dvh] size-[100vh]"');

  expect(
    run({
      "package.json": JSON.stringify({
        dependencies: { tailwindcss: "~3.4.17" },
      }),
    }).fixed,
  ).toContain('className="h-dvh min-h-dvh size-[100dvh]"');

  const unknown = run({});

  expect(unknown.messages).toStrictEqual([
    "h-screen ignores mobile browser chrome. Use h-dvh.",
    "min-h-[100vh] ignores mobile browser chrome. Use min-h-[100dvh].",
    "size-[100vh] ignores mobile browser chrome. Use size-[100dvh].",
  ]);

  expect(unknown.fixed).toContain(
    'className="h-screen min-h-[100dvh] size-[100dvh]"',
  );
});

test("turns the viewport height checks off with dvh", () => {
  const result = lint(
    "prefer-shorthand",
    {
      "src/app/page.tsx":
        'export default function Fixture() {\n  return <div className="min-h-[100vh]" style={{ height: "100vh" }} />;\n}\n',
    },
    { dvh: false },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("only suggests square and z-index utilities available in Tailwind 3", () => {
  const code =
    'export const icon = <span className="w-4 h-4 z-[999] md:z-[-1] hover:z-[20]" />;\n';
  for (const [version, expected] of [
    ["3.3.5", "w-4 h-4"],
    ["3.4.17", "size-4"],
  ] as const) {
    const files = {
      "package.json": JSON.stringify({
        dependencies: { tailwindcss: version },
      }),
    };
    expect(fixed("prefer-shorthand", code, undefined, files)).toBe(
      code.replace("w-4 h-4", expected).replace("hover:z-[20]", "hover:z-20"),
    );
    expect(
      lint("prefer-shorthand", { ...files, "src/app/page.tsx": code })[
        "src/app/page.tsx"
      ],
    ).toHaveLength(expected === "size-4" ? 2 : 1);
  }
});

test("leaves custom dimensions and describes relative sizing without assuming a square", () => {
  const code =
    '<div className="w-40 h-20"><div className="w-full h-full" /><div className="w-sidebar h-sidebar" /></div>';
  expect(
    lint("prefer-shorthand", { "src/page.tsx": code })["src/page.tsx"],
  ).toStrictEqual(["w-full h-full set both dimensions. Use size-full."]);
  expect(fixed("prefer-shorthand", code)).toBe(
    code.replace("w-full h-full", "size-full"),
  );
});
