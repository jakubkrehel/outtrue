import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/complete-truncation";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports truncation that is missing a property", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<p className="text-ellipsis" />',
        '<p className="overflow-hidden md:text-ellipsis" />',
        "<p style={{ WebkitLineClamp: 2 }} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "text-ellipsis draws no ellipsis without overflow-hidden and whitespace-nowrap. Write truncate, which sets all three.",
    "md:text-ellipsis draws no ellipsis without whitespace-nowrap. Write truncate, which sets all three.",
    "WebkitLineClamp only clamps a box that also has display: -webkit-box, a vertical box-orient and overflow: hidden. Write the line-clamp-2 class, which sets all four.",
  ]);
});

test("leaves complete truncation and what it cannot read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<p className="truncate" />',
        '<input className="text-ellipsis" />',
        '<m.input className="text-ellipsis" />',
        '<InputBase className="text-ellipsis" />',
        '<p className="overflow-hidden text-ellipsis whitespace-nowrap" />',
        '<p className="line-clamp-2 text-ellipsis" />',
        '<p className={cn("text-ellipsis", props.className)} />',
        '<p style={{ display: "-webkit-box", WebkitLineClamp: 2 }} />',
        '<p className="line-clamp-2" style={{ WebkitLineClamp: 3 }} />',
        "<p style={{ ...props, WebkitLineClamp: 2 }} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves an ellipsis on any overflow but visible and properties set another way", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<p className="overflow-x-auto text-ellipsis whitespace-nowrap" />',
        '<p className="overflow-y-hidden text-ellipsis whitespace-nowrap" />',
        '<p className="overflow-hidden text-ellipsis [white-space:nowrap]" />',
        '<p className="text-ellipsis" style={{ overflow: "hidden", whiteSpace: "nowrap" }} />',
        '<p className="text-ellipsis" style={props.style} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("names the style properties for a clamp count that is not a number", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page("<p style={{ WebkitLineClamp: props.lines }} />"),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    'WebkitLineClamp only clamps a box that also has display: -webkit-box, a vertical box-orient and overflow: hidden. Add display: "-webkit-box", WebkitBoxOrient: "vertical" and overflow: "hidden" to this style.',
  ]);
});

const nested = (item: string, inner: string) =>
  `This ${item} is a flex item that won't shrink below the text of the truncate ${inner} inside it, so long text overflows the row instead of truncating. Add min-w-0.`;

test("reports the flex item around a truncate that cannot shrink", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="flex items-center gap-2">',
        "  <Avatar />",
        "  <div>",
        '    <p className="truncate">{props.className}</p>',
        "  </div>",
        "</div>",
        '<div className="flex items-center justify-between gap-2">',
        '  <div className="flex items-center gap-2">',
        '    <Folder className="size-4 shrink-0" />',
        '    <span className="truncate">{props.className}</span>',
        "  </div>",
        '  <button type="button">Edit</button>',
        "</div>",
        '<div className="flex gap-2">',
        '  <div className="flex-1">',
        '    <h2 className="overflow-hidden text-ellipsis whitespace-nowrap">{props.className}</h2>',
        "  </div>",
        "</div>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    nested("<div>", "<p>"),
    nested("<div>", "<span>"),
    "This <div> is a flex item that won't shrink below the text of the text-ellipsis <h2> inside it, so long text overflows the row instead of truncating. Add min-w-0.",
  ]);
});

test("walks through block parents, maps and conditions to the flex item", () => {
  const result = lint(rule, {
    "src/app/page.tsx": `export default function Fixture(props: { items: { id: string; name: string }[]; open: boolean; url: string }) {
  return (
    <section>
      <div className="flex items-center gap-x-2">
        <LinkLogo />
        <div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <a className="truncate" href={props.url}>{props.url}</a>
            </div>
          </div>
        </div>
      </div>
      <ul className="flex gap-2">
        {props.items.map((item) => (
          <li key={item.id}>
            <p className="truncate">{item.name}</p>
          </li>
        ))}
      </ul>
      <motion.div className="flex gap-2">
        {props.open && (
          <article>
            <h3 className="truncate">{props.url}</h3>
          </article>
        )}
      </motion.div>
    </section>
  );
}
`,
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    nested("<div>", "<a>"),
    nested("<li>", "<p>"),
    nested("<article>", "<h3>"),
  ]);
});

test("reports break-words on a flex item and around one", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="flex gap-2">',
        '  <Check className="size-4 shrink-0" />',
        '  <p className="break-words">{props.className}</p>',
        "</div>",
        '<div className="flex gap-2">',
        "  <div>",
        '    <p className="wrap-break-word">{props.className}</p>',
        "  </div>",
        "</div>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "This break-words <p> is a flex item that won't shrink below its longest word, so a long URL overflows the row instead of breaking. Add min-w-0.",
    "This <div> is a flex item that won't shrink below the longest word of the wrap-break-word <p> inside it, so a long URL overflows the row instead of breaking. Add min-w-0.",
  ]);
});

test("reports each flex item once", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="flex gap-2">',
        "  <div>",
        '    <p className="truncate">{props.className}</p>',
        '    <p className="truncate">{props.className}</p>',
        "  </div>",
        "</div>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([nested("<div>", "<p>")]);
});

test("leaves a flex item that can shrink and text that fits", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="flex items-center gap-2"><img className="size-8 shrink-0 rounded-full" src="/a.png" alt="" /><span className="truncate">{props.className}</span></div>',
        '<div className="flex items-center gap-2"><div className="min-w-0 flex-1"><p className="truncate">{props.className}</p></div></div>',
        '<div className="flex items-center gap-2"><div className="grid"><span className="truncate">{props.className}</span></div></div>',
        '<div className="flex items-center gap-2"><div className="max-w-28"><p className="truncate">{props.className}</p></div></div>',
        '<div className="flex items-center"><div className="flex items-center"><span className="truncate">Opus 4.5</span></div></div>',
        '<figcaption className="flex w-full justify-end"><div className="flex w-full items-center gap-2"><span className="truncate">{props.className}</span></div></figcaption>',
        '<div className="flex flex-col"><p className="truncate">{props.className}</p></div>',
        '<div className="flex"><Card><p className="truncate">{props.className}</p></Card></div>',
        '<div className="flex"><div className="shrink-0"><p className="truncate">{props.className}</p></div></div>',
        '<div className="flex"><div className="absolute"><p className="truncate">{props.className}</p></div></div>',
        '<div className="flex"><div style={{ minWidth: 0 }}><p className="truncate">{props.className}</p></div></div>',
        '<div className="flex"><div><p className="line-clamp-2">{props.className}</p></div></div>',
        '<div className="flex gap-2"><p className="break-words min-w-0">{props.className}</p></div>',
        '<div className="flex gap-2"><p className="wrap-anywhere">{props.className}</p></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves rows that wrap or scroll and columns that do not stretch", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="flex flex-wrap gap-2"><div><p className="truncate">{props.className}</p></div></div>',
        '<div className="flex overflow-x-auto"><div><p className="truncate">{props.className}</p></div></div>',
        '<div className="flex"><div className="flex flex-col items-center"><p className="truncate">{props.className}</p></div></div>',
        '<div className="flex"><div><span className="truncate">{props.className}</span></div></div>',
        '<div className={cn("flex", props.className)}><div><p className="truncate">{props.className}</p></div></div>',
        '<div className="flex" style={{ flexDirection: "column" }}><div><p className="truncate">{props.className}</p></div></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a flex item that a parent variant or containment lets shrink", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="flex *:min-w-0"><div><p className="truncate">{props.className}</p></div></div>',
        '<div className="flex [&>div]:min-w-0"><div><p className="truncate">{props.className}</p></div></div>',
        '<div className="**:min-w-0"><div className="flex"><div><p className="truncate">{props.className}</p></div></div></div>',
        '<div className="flex"><div className="@container/card flex-1"><p className="truncate">{props.className}</p></div></div>',
        '<div className="flex"><div><div className="@container"><p className="truncate">{props.className}</p></div></div></div>',
        '<div className="flex"><div><p className="contain-inline-size truncate">{props.className}</p></div></div>',
        '<div className="flex"><div style={{ containerType: "inline-size" }}><p className="truncate">{props.className}</p></div></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves text that min-w-0 on the flex item would not truncate", () => {
  const result = lint(rule, {
    "src/app/page.tsx": `import { createPortal } from "react-dom";

export default function Fixture(props: { className?: string }) {
  return (
    <section>
      <div className="flex"><div><span className="inline-block truncate">{props.className}</span></div></div>
      <div className="flex"><div className="flex flex-col"><p className="self-center truncate">{props.className}</p></div></div>
      <div className="flex"><div className="flex flex-col"><p className="mx-auto truncate">{props.className}</p></div></div>
      <div className="flex">{createPortal(<div><p className="truncate">{props.className}</p></div>, document.body)}</div>
    </section>
  );
}
`,
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads a row that only lays out side by side from a breakpoint, and a button that is a flex item", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="flex flex-col md:flex-row"><div><p className="truncate">{props.className}</p></div></div>',
        '<div className="flex"><button type="button"><p className="truncate">{props.className}</p></button></div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    nested("<div>", "<p>"),
    nested("<button>", "<p>"),
  ]);
});

test("adds min-w-0 to the flex item", () => {
  const code = page(
    [
      '<div className="flex gap-2">',
      '  <div className="flex items-center gap-2"><span className="truncate">{props.className}</span></div>',
      '  <div><p className="truncate">{props.className}</p></div>',
      '  <div className={cn("grow", props.className && "opacity-50")}><p className="truncate">{props.className}</p></div>',
      '  <p className="break-words">{props.className}</p>',
      "</div>",
    ].join("\n      "),
  );

  expect(fixed(rule, code)).toBe(
    page(
      [
        '<div className="flex gap-2">',
        '  <div className="flex items-center gap-2 min-w-0"><span className="truncate">{props.className}</span></div>',
        '  <div className="min-w-0"><p className="truncate">{props.className}</p></div>',
        '  <div className={cn("grow min-w-0", props.className && "opacity-50")}><p className="truncate">{props.className}</p></div>',
        '  <p className="break-words min-w-0">{props.className}</p>',
        "</div>",
      ].join("\n      "),
    ),
  );
});
