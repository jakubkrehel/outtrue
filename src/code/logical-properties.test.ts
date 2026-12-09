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
    side("left-0", "left", "inset-s-0"),
    side("border-l-2", "left", "border-s-2"),
    side("rounded-tl-lg", "top left", "rounded-ss-lg"),
    side("rounded-r", "right", "rounded-e"),
    side("float-right", "right", "float-end"),
    side("scroll-pl-4", "left", "scroll-ps-4"),
    side("pl-2!", "left", "ps-2!"),
  ]);

  expect(fixed(rule, code)).toContain(
    'className="ms-4 md:pe-6 -me-2 text-start inset-s-0 border-s-2 rounded-ss-lg rounded-e float-end scroll-ps-4 ps-2!"',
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
