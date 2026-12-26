import { expect, test } from "vitest";

import { lint, classPage as page, manifest } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-transition-all";

test("names the one group that changes", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page("rounded-xl transition-all hover:bg-gray-200"),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition-all transitions every property, so a layout property that changes by accident animates too. Only colors changes here, so write transition-colors.",
  ]);
});

test("lists the properties when several groups change", () => {
  const result = lint(rule, {
    "apps/new/package.json": manifest("^4.1.0"),
    "apps/new/src/page.tsx": page(
      "md:transition-all hover:bg-gray-200 active:scale-95",
    ),
    "apps/old/package.json": manifest("^3.4.0"),
    "apps/old/src/page.tsx": page(
      "transition-all hover:bg-gray-200 active:scale-95",
    ),
    "src/app/page.tsx": page(
      "transition-all hover:shadow-lg hover:-translate-y-0.5",
    ),
  });

  expect(result["apps/new/src/page.tsx"]).toStrictEqual([
    "md:transition-all transitions every property, so a layout property that changes by accident animates too. Colors and transform change here, so write md:transition-[background-color,scale].",
  ]);
  expect(result["apps/old/src/page.tsx"]).toStrictEqual([
    "transition-all transitions every property, so a layout property that changes by accident animates too. Colors and transform change here, so write transition-[background-color,transform].",
  ]);
  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition-all transitions every property, so a layout property that changes by accident animates too. Shadow and transform change here, so write transition-[box-shadow,transform,translate].",
  ]);
});

test("lists the choices when nothing in the string changes", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page("transition-all hover:border-2"),
  });

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "Name what changes: transition-colors",
  );
});

test("names what its style changes", () => {
  const result = lint(rule, {
    "src/app/page.tsx":
      'import { cn } from "@/lib/cn";\n\nexport function Bar({ height, speaking }: { height: number; speaking: boolean }) {\n  return (\n    <div\n      className={cn("flex-1 transition-all bg-border data-[highlighted=true]:bg-chart-3", speaking && "bg-chart-3")}\n      style={{ height: `${height}%`, animationDuration: "300ms" }}\n    />\n  );\n}\n\nexport function Budget({ over, percentage }: { over: boolean; percentage: number }) {\n  return <div className={cn("h-full transition-all", over ? "bg-red-500" : "bg-green-500")} style={{ width: `${percentage}%` }} />;\n}\n\nexport function Progress({ value }: { value: number }) {\n  return <div className="size-full transition-all" style={{ transform: `translateX(-${100 - value}%)` }} />;\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition-all transitions every property, so a layout property that changes by accident animates too. Its style sets height, so write transition-[height,background-color].",
    "transition-all transitions every property, so a layout property that changes by accident animates too. Its style sets width, so write transition-[width,background-color].",
    "transition-all transitions every property, so a layout property that changes by accident animates too. Only transform changes here, so write transition-transform.",
  ]);
});

test("reads the style a condition sets", () => {
  const result = lint(rule, {
    "src/app/page.tsx":
      'import type { CSSProperties } from "react";\n\nimport { cn } from "@/lib/cn";\n\nexport default function Fixture({ hex, side, width }: { hex?: string; side: string; width?: number }) {\n  return (\n    <section>\n      <button className={cn("size-6 ring-black/10 transition-all", "hover:ring")} style={hex ? { backgroundColor: hex } : undefined} />\n      <div className="transition-all hover:opacity-80" style={width !== undefined && ({ width } as CSSProperties)} />\n      <div className="transition-all hover:opacity-80" style={{ [side]: 0 }} />\n    </section>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition-all transitions every property, so a layout property that changes by accident animates too. Colors and shadow change here, so write transition-[background-color,box-shadow].",
    "transition-all transitions every property, so a layout property that changes by accident animates too. Its style sets width, so write transition-[width,opacity].",
    "transition-all transitions every property, so a layout property that changes by accident animates too. Name what changes: transition-colors, transition-opacity, transition-transform, or a list such as transition-[opacity,scale].",
  ]);
});

test("reads the changes on the box the transition is on", () => {
  const result = lint(rule, {
    "src/app/page.tsx":
      'import { cn } from "@/lib/cn";\n\nexport default function Fixture({ color, focused }: { color: string; focused: boolean }) {\n  return (\n    <section>\n      <div className={cn("hover:bg-gray-100 [&>pre>code>:not(.focused)]:transition-all", focused && "[&>pre>code>:not(.focused)]:opacity-50")} style={{ width: 10 }} />\n      <span className="after:absolute after:h-8 after:bg-border after:transition-all after:hover:h-10 hover:opacity-80" />\n      <ul className="*:transition-all *:hover:scale-105" style={{ color }} />\n    </section>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "[&>pre>code>:not(.focused)]:transition-all transitions every property, so a layout property that changes by accident animates too. Only opacity changes here, so write [&>pre>code>:not(.focused)]:transition-opacity.",
    "after:transition-all transitions every property, so a layout property that changes by accident animates too. Name what changes: transition-colors, transition-opacity, transition-transform, or a list such as transition-[opacity,scale].",
    "*:transition-all transitions every property, so a layout property that changes by accident animates too. Name what changes: transition-colors, transition-opacity, transition-transform, or a list such as transition-[opacity,scale].",
  ]);
});

test("counts the classes a condition turns on", () => {
  const result = lint(rule, {
    "src/app/page.tsx":
      'import { cn } from "@/lib/cn";\n\nexport default function Fixture({ copied, open }: { copied: boolean; open: boolean }) {\n  return (\n    <section>\n      <span className={cn("absolute size-4 transition-all", copied ? "scale-100 opacity-100" : "scale-0 opacity-0")} />\n      <span className={`transition-all ${open ? "bg-gray-100" : "bg-white"}`} />\n    </section>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition-all transitions every property, so a layout property that changes by accident animates too. Transform and opacity change here, so write transition-[transform,scale,opacity].",
    "transition-all transitions every property, so a layout property that changes by accident animates too. Only colors changes here, so write transition-colors.",
  ]);
});

test("leaves out the theme, the screen size and other boxes when something else changes", () => {
  const result = lint(rule, {
    "src/app/page.tsx": `export default function Fixture() {\n  return (\n    <section>\n      <figure className="transition-all hover:scale-[1.03] dark:bg-transparent md:bg-white placeholder:text-gray-500 [&_svg]:text-red-500 focus-visible:outline-none hover:border-t-2 sm:text-left" />\n      <svg className="scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />\n      <span className="transition-all [.group:hover_&]:opacity-100 [@media(min-width:900px)]:bg-white" />\n    </section>\n  );\n}\n`,
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition-all transitions every property, so a layout property that changes by accident animates too. Only transform changes here, so write transition-transform.",
    "transition-all transitions every property, so a layout property that changes by accident animates too. Only transform changes here, so write transition-transform.",
    "transition-all transitions every property, so a layout property that changes by accident animates too. Only opacity changes here, so write transition-opacity.",
  ]);
});

test("reads the classes when the style is Motion's or cannot be read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": `import { motion } from "motion/react";\n\nexport default function Fixture({ style, x }: { style: object; x: number }) {\n  return (\n    <section>\n      <motion.div className="transition-all hover:bg-gray-100" style={{ x }} />\n      <div className="transition-all hover:bg-gray-100" style={style} />\n      <div className="transition-all hover:bg-gray-100" style={{ "--x": x }} />\n      <div className="transition-all hover:bg-gray-100" style={{ ...style, height: x }} />\n    </section>\n  );\n}\n`,
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition-all transitions every property, so a layout property that changes by accident animates too. Only colors changes here, so write transition-colors.",
    "transition-all transitions every property, so a layout property that changes by accident animates too. Name what changes: transition-colors, transition-opacity, transition-transform, or a list such as transition-[opacity,scale].",
    "transition-all transitions every property, so a layout property that changes by accident animates too. Name what changes: transition-colors, transition-opacity, transition-transform, or a list such as transition-[opacity,scale].",
    "transition-all transitions every property, so a layout property that changes by accident animates too. Name what changes: transition-colors, transition-opacity, transition-transform, or a list such as transition-[opacity,scale].",
  ]);
});

test("leaves the component's style out of what a slot's classes change", () => {
  const result = lint(rule, {
    "src/app/page.tsx": `import { Popover } from "@/components/popover";\n\nexport default function Fixture({ wide }: { wide: boolean }) {\n  return <Popover style={{ width: wide ? 320 : 240 }} contentClassName="transition-all hover:opacity-50" />;\n}\n`,
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition-all transitions every property, so a layout property that changes by accident animates too. Name what changes: transition-colors, transition-opacity, transition-transform, or a list such as transition-[opacity,scale].",
  ]);
});

test("leaves the named transitions", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      "transition transition-colors transition-[opacity,scale] transition-none",
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads a shared constant at every site that uses it", () => {
  const result = lint(rule, {
    "src/app/page.tsx":
      'import { cn } from "@/lib/cn";\n\nconst lift = "hover:scale-105";\n\nexport default function Fixture() {\n  return (\n    <section>\n      <a className={cn("transition-all", lift)} />\n      <b className={cn("transition-all", lift)} />\n    </section>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition-all transitions every property, so a layout property that changes by accident animates too. Only transform changes here, so write transition-transform.",
    "transition-all transitions every property, so a layout property that changes by accident animates too. Only transform changes here, so write transition-transform.",
  ]);
});

test("reports all written as an arbitrary value or property", () => {
  const result = lint(rule, {
    "src/app/page.tsx": `export default function Fixture() {\n  return (\n    <section>\n      <a className="transition-[all] hover:bg-gray-100" />\n      <b className="md:hover:transition-[opacity,all] hover:opacity-80" />\n      <i className="[transition:all_150ms_ease-out] hover:bg-gray-100" />\n      <s className="[transition:all_150ms] hover:opacity-80 active:scale-95" />\n      <u className="[transition-property:all]" />\n    </section>\n  );\n}\n`,
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition-[all] transitions every property, so a layout property that changes by accident animates too. Only colors changes here, so write transition-colors.",
    "md:hover:transition-[opacity,all] transitions every property, so a layout property that changes by accident animates too. Only opacity changes here, so write md:hover:transition-opacity.",
    "[transition:all_150ms_ease-out] transitions every property, so a layout property that changes by accident animates too. Only background-color changes here, so write [transition:background-color_150ms_ease-out].",
    "[transition:all_150ms] transitions every property, so a layout property that changes by accident animates too. Opacity, transform and scale change here, so write [transition:opacity_150ms,transform_150ms,scale_150ms].",
    "[transition-property:all] transitions every property, so a layout property that changes by accident animates too. Name what changes in place of all, as in [transition-property:opacity].",
  ]);
});

test("reports a style whose transition is all", () => {
  const result = lint(rule, {
    "src/app/page.tsx": [
      'import { motion } from "motion/react";',
      "",
      "export default function Fixture({ ms, offset, scale, shown, x }) {",
      "  return (",
      "    <section>",
      "      <circle style={{ strokeDashoffset: offset, transition: 'all var(--transition-length) ease var(--delay)' }} />",
      "      <div style={{ transform: `translateX(${x}px)`, transition: 'all 200ms ease-out' }} />",
      "      <div style={{ transitionProperty: 'all', transitionDuration: '150ms' }} />",
      "      <div style={{ opacity: shown ? 1 : 0, transition: `all ${ms}ms` }} />",
      '      <div className="hover:bg-gray-100" style={{ transform: `scale(${scale})`, transition: "200ms all ease-out" }} />',
      '      <motion.div style={{ x, transition: "all 0.2s" }} />',
      "    </section>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "transition: 'all var(--transition-length) ease var(--delay)' transitions every property, so a layout property that changes by accident animates too. Only strokeDashoffset changes here, so write transition: 'stroke-dashoffset var(--transition-length) ease var(--delay)'.",
    "transition: 'all 200ms ease-out' transitions every property, so a layout property that changes by accident animates too. Only transform changes here, so write transition: 'transform 200ms ease-out'.",
    "transitionProperty: 'all' transitions every property, so a layout property that changes by accident animates too. Name what changes in place of all, as in transitionProperty: 'opacity'.",
    "transition: `all ${ms}ms` transitions every property, so a layout property that changes by accident animates too. Only opacity changes here, so write opacity in place of all.",
    'transition: "200ms all ease-out" transitions every property, so a layout property that changes by accident animates too. Transform and backgroundColor change here, so write transition: "200ms transform ease-out, 200ms background-color ease-out".',
    'transition: "all 0.2s" transitions every property, so a layout property that changes by accident animates too. Name what changes in place of all, as in transition: "opacity 0.2s".',
  ]);
});

test("leaves a style that names what it transitions", () => {
  const result = lint(rule, {
    "src/app/page.tsx": [
      'import { motion } from "motion/react";',
      "",
      "const card = { transition: 'all 1s' };",
      "",
      "export default function Fixture({ styles, transitionValue }) {",
      "  return (",
      "    <section>",
      "      <div style={{ transition: 'opacity 150ms ease-out' }} />",
      "      <div style={{ transition: 'transform 200ms ease-out, opacity 200ms ease-out' }} />",
      "      <div style={{ transition: transitionValue }} />",
      "      <div style={{ transition: 'none' }} />",
      "      <div style={{ '--transition': 'all 1s' }} />",
      "      <div style={{ transition: 'display 200ms allow-discrete, opacity 200ms var(--all)' }} />",
      "      <div style={styles} />",
      "      <motion.div transition={{ duration: 0.2 }} />",
      '      <div className="[transition:opacity_150ms] [transition-property:opacity,scale] transition-[opacity,scale]" />',
      "    </section>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("ignores static class keys when naming the changing property", () => {
  const result = lint(rule, {
    "src/app/page.tsx": `import { cn } from "./cn";
      export const Panel = ({active}: {active: boolean}) =>
        <div className={cn("transition-all", {"bg-red-500": false, "scale-100": true, "opacity-50": active})} />;`,
  });
  expect(result["src/app/page.tsx"]?.[0]).toContain(
    "Only opacity changes here",
  );
});

test("keeps quoted style keys and gradient custom properties in advice", () => {
  const path = "src/app/page.tsx";
  const messages = lint(rule, {
    [path]: `const a=<><div style={{'transition-property':'all'}} className="hover:opacity-80"/><div style={{transition:"all 150ms"}} className="hover:from-blue-600 hover:to-blue-800"/></>;`,
  })[path];
  expect(messages?.[0]).toContain("write 'transition-property': 'opacity'");
  expect(messages?.[1]).toContain(
    "--tw-gradient-from and --tw-gradient-to change here",
  );
});
