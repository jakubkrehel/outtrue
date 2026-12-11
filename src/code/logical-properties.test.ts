import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/logical-properties";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string; message?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

const side = (token: string, name: string, written: string) =>
  `${token} is the ${name} side in every language, so it lands on the wrong side in a right-to-left layout. Write ${written}.`;

test("reports a class that names a physical side, and fixes it", () => {
  const code = page(
    '<div className="ml-4 md:pr-6 -mr-2 text-left left-0 border-l-2 rounded-tl-lg rounded-r float-right scroll-pl-4 pl-2!" />',
  );
  const result = lint(rule, { [path]: code });

  expect(result[path]).toStrictEqual([
    side("ml-4", "left", "ms-4"),
    side("md:pr-6", "right", "md:pe-6"),
    side("-mr-2", "right", "-me-2"),
    side("text-left", "left", "text-start"),
    side("left-0", "left", "start-0"),
    side("border-l-2", "left", "border-s-2"),
    side("rounded-tl-lg", "top left", "rounded-ss-lg"),
    side("rounded-r", "right", "rounded-e"),
    side("float-right", "right", "float-end"),
    side("scroll-pl-4", "left", "scroll-ps-4"),
    side("pl-2!", "left", "ps-2!"),
  ]);

  expect(fixed(rule, code)).toContain(
    'className="ms-4 md:pe-6 -me-2 text-start start-0 border-s-2 rounded-ss-lg rounded-e float-end scroll-ps-4 ps-2!"',
  );
});

test("writes inset-s and inset-e from Tailwind 4.2, where they replace start and end", () => {
  const code = page('<div className="absolute left-0 -right-2" />');
  const project = {
    "package.json": JSON.stringify({
      devDependencies: { tailwindcss: "^4.2.0" },
    }),
  };
  const result = lint(rule, { ...project, [path]: code });

  expect(result[path]).toStrictEqual([
    side("left-0", "left", "inset-s-0"),
    side("-right-2", "right", "-inset-e-2"),
  ]);

  expect(fixed(rule, code, undefined, project)).toContain(
    'className="absolute inset-s-0 -inset-e-2"',
  );
});

test("leaves logical classes, centering and a side set per direction", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="ms-4 pe-6 text-start inset-s-0 start-0 border-s rounded-ss-lg" />',
        '<div className="left-1/2 -translate-x-1/2 mx-auto px-4 mt-2" />',
        '<div className="ltr:ml-4 rtl:mr-4" />',
        '<div className="left-[env(safe-area-inset-left)]" />',
        '<div className="text-center border leading-6 placeholder-gray-500" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves a pair that sets both sides alike and a box that spans the width", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="absolute left-0 right-0 top-0" />',
        '<div className="absolute -left-2 -right-2 pl-4 pr-4" />',
        '<div className="absolute bottom-0 left-0 w-full" />',
        '<div className="absolute left-0 w-full max-w-sm" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([side("left-0", "left", "start-0")]);
});

test("leaves a class behind a variant that names a side", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="data-[side=left]:slide-in-from-right-2 data-[side=right]:pl-2" />',
        '<div className="group-data-[side=right]:border-l data-[vaul-drawer-direction=right]:border-l" />',
        '<div className="[&[align=right]]:text-right" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves a class chosen for a side or set again for right-to-left", () => {
  const result = lint(rule, {
    [path]: [
      'import { cva } from "class-variance-authority";',
      "",
      'const sheet = cva("fixed", {',
      '  variants: { side: { left: "inset-y-0 left-0 border-r", right: "inset-y-0 right-0 border-l" } },',
      "});",
      "",
      'export default function Fixture(props: { side: "left" | "right" }) {',
      "  return (",
      "    <section>",
      "      <div className={sheet({ side: props.side })} />",
      '      <div className={props.side === "right" ? "border-l" : "border-r"} />',
      '      <div className={cn(props.side === "left" && "pl-2")} />',
      '      <Tooltip className="ml-2" side="right" />',
      '      <div className="text-left" dir="ltr" />',
      '      <div className="ml-4 rtl:ml-0 rtl:mr-4" />',
      "    </section>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves a side that moves with a transform, a tilt, an origin or a gradient", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="absolute left-0 -translate-x-full" />',
        '<div className="absolute right-0 top-full origin-top-right" />',
        '<div className="absolute inset-y-0 right-0 w-12 bg-linear-to-l from-white" />',
        '<div className="fixed inset-y-0 left-0 data-[state=open]:slide-in-from-left" />',
        '<div className="absolute left-1/2 -ml-7" />',
        '<div className="absolute left-2 -rotate-58" />',
        '<div className="absolute top-0 left-0 origin-[0%_0%]" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("reports a side next to a rotation that only turns an icon", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="absolute top-2 right-2 rotate-45" />',
        '<div className="absolute left-2 data-open:rotate-90" />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    side("right-2", "right", "end-2"),
    side("left-2", "left", "start-2"),
  ]);
});

test("reports a side in one branch when the other branch centers", () => {
  const result = lint(rule, {
    [path]: page(
      '<div className={cn("absolute", props.message ? "-left-12 top-1/2 -translate-y-1/2" : "-top-12 left-1/2 -translate-x-1/2")} />',
    ),
  });

  expect(result[path]).toStrictEqual([side("-left-12", "left", "-start-12")]);
});

test("leaves an optical nudge on a play icon", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<button className="grid size-16 place-items-center">',
        '        {props.message ? (<PauseIcon />) : (<PlayIcon className="ml-0.5" />)}',
        "      </button>",
        '      <Toggle icon={<IconPlay className="mr-px" />} />',
        '      <span><svg aria-label="Play icon" className={cn(props.message && "ml-1.5")} /></span>',
        '      <button><PlayIcon className="mr-2" />Play</button>',
      ].join("\n"),
    ),
  });

  expect(result[path]).toStrictEqual([side("mr-2", "right", "me-2")]);
});

test("leaves an email template, since mail clients do not read logical properties", () => {
  const result = lint(rule, {
    [path]: [
      'import { Section, Text } from "@react-email/components";',
      "",
      "export default function Email() {",
      "  return (",
      "    <Section>",
      '      <Text className="text-left pl-4">Welcome</Text>',
      "    </Section>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result[path]).toHaveLength(0);
});

test("reads a namespaced, member or valueless class attribute without failing", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<svg:g className="ml-2" />',
        '<Card.Body className="pr-4" />',
        "<div className />",
      ].join("\n      "),
    ),
    "src/app/empty.tsx": "",
  });

  expect(result[path]).toStrictEqual([
    side("ml-2", "left", "ms-2"),
    side("pr-4", "right", "pe-4"),
  ]);
  expect(result["src/app/empty.tsx"] ?? []).toHaveLength(0);
});

test("leaves a class that the installed Tailwind does not have yet", () => {
  const code = page(
    '<div className="ml-4 text-left float-left clear-right" />',
  );
  const older = lint(rule, {
    "package.json": JSON.stringify({
      devDependencies: { tailwindcss: "~3.2.7" },
    }),
    [path]: code,
  });
  const newer = lint(rule, {
    "package.json": JSON.stringify({
      devDependencies: { tailwindcss: "^3.3.0" },
    }),
    [path]: code,
  });

  expect(older[path]).toStrictEqual([side("text-left", "left", "text-start")]);
  expect(newer[path]).toStrictEqual([
    side("ml-4", "left", "ms-4"),
    side("text-left", "left", "text-start"),
  ]);
});

test("leaves the part of a class that a template splits", () => {
  const result = lint(rule, {
    [path]: page(
      "<div className={`absolute left-[${props.message}px] top-0 ml-${props.message} pr-2 ${props.className}`} />",
    ),
  });

  expect(result[path]).toStrictEqual([side("pr-2", "right", "pe-2")]);
});

test("reports a side behind a condition named for a slot", () => {
  const result = lint(rule, {
    [path]: [
      "export default function Fixture(props: { inputRight?: string; leftIcon?: string }) {",
      "  return (",
      "    <section>",
      '      {props.inputRight && <div className="mr-2">{props.inputRight}</div>}',
      '      <span className={props.leftIcon ? "pl-8" : "pl-3"} />',
      "    </section>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result[path]).toStrictEqual([
    side("mr-2", "right", "me-2"),
    side("pl-8", "left", "ps-8"),
    side("pl-3", "left", "ps-3"),
  ]);
});

test("leaves a side chosen by the direction or a corner, or under a fixed dir", () => {
  const result = lint(rule, {
    [path]: [
      "export default function Fixture(props: { corner: string; dir: string; isRtl: boolean }) {",
      "  return (",
      "    <section>",
      '      <div className={props.isRtl ? "mr-2" : "ml-2"} />',
      '      <div className={props.dir === "rtl" ? "pr-4" : "pl-4"} />',
      '      <div className={props.corner === "top-left" ? "-left-px" : "-right-px"} />',
      '      <pre dir="ltr">',
      '        <span className="pr-4 text-right">1</span>',
      "      </pre>",
      "    </section>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves both sides set in two class strings, unless one is conditional", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className={cn("absolute left-0", "right-0")} />',
        '<div className={cn("pl-4", "pr-4")} />',
        '<div className={cn("pl-2", props.message && "pr-2")} />',
        '<div className={props.message ? "sm:pr-1" : "sm:pl-1"} />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    side("pl-2", "left", "ps-2"),
    side("pr-2", "right", "pe-2"),
    side("sm:pr-1", "right", "sm:pe-1"),
    side("sm:pl-1", "left", "sm:ps-1"),
  ]);
});

test("leaves an inset that a style or an animation moves across", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="fixed top-0 left-0" style={{ x: props.message }} />',
        '<motion.div className="absolute right-0" animate={{ x: 40 }} />',
        '<div className="absolute left-0 ml-2" style={{ transform: props.message }} />',
        '<motion.div className="absolute left-1" animate={{ transform: props.message ? "translateY(0%)" : "none" }} />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    side("ml-2", "left", "ms-2"),
    side("left-1", "left", "start-1"),
  ]);
});

test("leaves mirrored twins, which look the same in either direction", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="relative">',
        '        <span className="absolute -top-2 -left-2 size-4" />',
        '        <span className="absolute -top-2 -right-2 size-4" />',
        '        <span className="absolute bottom-2 -left-2 size-4" />',
        '        <span className="absolute -right-2 bottom-2 size-4" />',
        '        <span className={cn("absolute inset-y-0 border-l", "left-0")} />',
        '        <span className={cn("absolute inset-y-0 border-l", "right-0")} />',
        '        <button className="absolute left-2">Previous</button>',
        '        <button className="absolute right-2">Next</button>',
        "      </div>",
      ].join("\n"),
    ),
  });

  expect(result[path]).toStrictEqual([
    side("border-l", "left", "border-s"),
    side("border-l", "left", "border-s"),
    side("left-2", "left", "start-2"),
    side("right-2", "right", "end-2"),
  ]);
});

test("reports a class written beside an HTML entity the same way in both linters", () => {
  const code = page('<div className="ml-4 [&amp;_svg]:size-4" />');

  expect(lint(rule, { [path]: code })[path]).toStrictEqual([
    side("ml-4", "left", "ms-4"),
  ]);
  expect(fixed(rule, code)).toBe(code);
});

test("reads a non-breaking space beside a play button the same in both linters", () => {
  const result = lint(rule, {
    [path]: page(
      '<p>\n        &nbsp;\n        <button aria-label="Play video" className="ml-2" type="button">Play</button>\n      </p>',
    ),
  });

  expect(result[path]).toHaveLength(0);
});
