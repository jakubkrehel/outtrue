import { expect, test } from "vitest";
import { fixed, lint } from "./rule.test-utils.ts";

const page = "src/app/page.tsx";
const css = "src/app/globals.css";
const tailwind = '@import "tailwindcss";';
const fixture = (classes: string) =>
  `export default () => <div className="${classes}" />;`;

test("renderer imports exempt earlier JSX from reports and fixes", () => {
  const code =
    'export function Mail(){return <Section className="p-[16px] bg-red-500" style={{display:"flex"}}/>} import { Section } from "@react-email/components";';
  for (const rule of [
    "no-inline-style",
    "no-raw-values",
    "semantic-tokens-only",
  ]) {
    expect(lint(rule, { [page]: code })[page]).toStrictEqual([]);
  }
  expect(fixed("no-raw-values", code)).toBe(code);
});

test.each([
  ["4.1.0", 0, 0],
  ["4.2.0", 8, 4],
] as const)(
  "uses the palette shipped with Tailwind %s",
  (version, raw, overrides) => {
    const hues = ["mauve", "mist", "olive", "taupe"];
    const files = {
      "package.json": JSON.stringify({
        dependencies: { tailwindcss: version },
      }),
      [page]: fixture(
        hues.map((hue) => `bg-${hue}-500 dark:shadow-${hue}-500`).join(" ") +
          " dark:shadow-card",
      ),
    };
    expect(lint("semantic-tokens-only", files)[page]).toHaveLength(raw);
    expect(lint("no-theme-overrides", files)[page]).toHaveLength(overrides);
  },
);

test("configured palettes match literal names and replace defaults", () => {
  const messages = lint(
    "semantic-tokens-only",
    { [page]: fixture("bg-brand.light-500 bg-brandXlight-500 bg-red-500") },
    { scales: ["brand.light", "["] },
  )[page];
  expect(messages).toHaveLength(1);
  expect(messages?.[0]).toContain("bg-brand.light-500");
});

test("checks steps on block borders and shadows but respects explicit utilities", () => {
  const absent = [
    "border-bs-gray-150",
    "border-be-gray-150",
    "text-shadow-gray-150",
    "drop-shadow-gray-150",
  ];
  const messages = lint("known-tokens", {
    [page]: fixture(
      [
        ...absent,
        "bg-gray-150",
        "text-gray-150",
        "fill-gray-150",
        "stroke-gray-150",
      ].join(" "),
    ),
    [css]:
      tailwind +
      ".bg-gray-150 { color:red } @utility text-gray-150 { color:red }",
    "src/custom.css":
      ".fill-gray-150 { fill:red } @utility stroke-gray-* { stroke:red }",
  })[page];
  expect(messages?.map((message) => message.split(" ")[0])).toStrictEqual(
    absent,
  );
});

test("distinguishes block-side border widths from colors", () => {
  const messages = lint("no-theme-overrides", {
    [page]: fixture(
      "dark:border-bs dark:border-be-2 dark:border-bs-hairline dark:border-bs-red-500 dark:text-shadow-xs dark:drop-shadow-md",
    ),
  })[page];
  expect(messages).toHaveLength(1);
  expect(messages?.[0]).toContain("dark:border-bs-red-500");
});

test("preserves widths overridden independently of spacing", () => {
  const code = fixture("w-[16px] p-[16px]");
  expect(
    fixed("no-raw-values", code, undefined, {
      [css]: tailwind + "@theme { --width-4:12rem }",
    }),
  ).toBe(code.replace("p-[16px]", "p-4"));
});

test.each([
  "@media (min-width:40rem){:root{--spacing:8px}}",
  "@supports (display:grid){:root{--spacing:8px}}",
  ".dark{--spacing:8px}",
  "@media (prefers-color-scheme:dark){:root{--spacing:8px}}",
])("leaves conditional spacing alone under %s", (override) => {
  const code = fixture("p-[16px]");
  expect(
    fixed("no-raw-values", code, undefined, { [css]: tailwind + override }),
  ).toBe(code);
});

test("checks braced SVG paint literals outside masks and references", () => {
  const messages = lint("no-raw-values", {
    [page]:
      'export default () => <svg><path fill={"#fff"} stroke={"#222"}/><mask><path fill={"#fff"}/></mask><use href={"#fff"} fill={paint}/></svg>;',
  })[page];
  expect(messages?.map((message) => message.split(" ")[0])).toStrictEqual([
    "#fff",
    "#222",
  ]);
});
