import { expect, test } from "vitest";

import { lint } from "./rule.test-utils.ts";

test("reports a color set for one theme", () => {
  const result = lint("no-theme-overrides", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="bg-white dark:bg-gray-900 dark:hover:text-muted dark:border-white/10" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(3);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "dark:bg-gray-900 sets a color for the dark theme",
  );
});

test("accepts theme classes that are not colors", () => {
  const result = lint("no-theme-overrides", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="dark:hidden dark:block dark:invert dark:text-sm dark:border-2 dark:border-t dark:shadow-none dark:ring-1 dark:text-center dark:outline-hidden dark:opacity-50" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("lets the design system set theme colors", () => {
  const result = lint("no-theme-overrides", {
    "src/design-system/components/button.tsx":
      'export default function Fixture() {\n  return (\n    <button className="dark:bg-gray-900" />\n  );\n}\n',
  });

  expect(result["src/design-system/components/button.tsx"]).toHaveLength(0);
});

test("accepts background and arbitrary classes that are not colors", () => {
  const result = lint("no-theme-overrides", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="dark:bg-cover dark:bg-no-repeat dark:bg-center dark:bg-left-top dark:bg-fixed dark:bg-[url(/dark.png)] dark:bg-linear-to-r dark:text-[13px] dark:border-x dark:border-t-2 dark:divide-x-2 dark:divide-y-reverse dark:ring-offset-2 dark:outline-offset-2 dark:border-spacing-2 dark:text-shadow-sm dark:to-50%" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports a color on a side or an offset", () => {
  const result = lint("no-theme-overrides", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="dark:border-t-red-500 dark:ring-offset-red-500 dark:border-x-border dark:bg-[#111] dark:text-[color:var(--ink)] dark:inset-ring-white/10" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(6);
});

test("accepts a named width on a side or on every side", () => {
  const result = lint("no-theme-overrides", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="dark:border-hairline dark:border-t-hairline dark:outline-hairline dark:ring-thick dark:border-x-thin dark:border-t-red-500" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);
});

test("reads more width names from the sizes option", () => {
  const result = lint(
    "no-theme-overrides",
    {
      "src/app/page.tsx":
        'export default function Fixture() {\n  return <div className="dark:border-chunky dark:border-hairline" />;\n}\n',
    },
    { sizes: ["chunky"] },
  );

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "dark:border-hairline",
  );
});

test("accepts a size with a line height or a legacy opacity", () => {
  const result = lint("no-theme-overrides", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="dark:text-sm/6 dark:text-lg/tight dark:bg-opacity-50 dark:text-white/50" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "dark:text-white/50",
  );
});

test("leaves a shadow the theme names and reports a shadow color", () => {
  const result = lint("no-theme-overrides", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="dark:shadow-custom dark:inset-shadow-card dark:shadow-lg dark:shadow-none dark:shadow-black/20 dark:shadow-zinc-900 dark:shadow-brand/50 dark:bg-zinc-900" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(4);

  expect(result["src/app/page.tsx"]?.join("\n")).not.toContain("shadow-custom");

  expect(result["src/app/page.tsx"]?.join("\n")).not.toContain("shadow-card");
});

test("leaves an outline offset written as a bracket or a variable", () => {
  const result = lint("no-theme-overrides", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="dark:outline-offset-[3px] dark:-outline-offset-[2px] dark:outline-offset-(--gap) dark:outline-white/10" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "dark:outline-white/10 sets a color for the dark theme at the call site. Use a token that changes with the theme, or add one.",
  ]);
});
