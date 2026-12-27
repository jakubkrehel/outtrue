import { expect, test } from "vitest";

import { lint, messagePage as page } from "../rules/rule.test-utils.ts";

const rule = "outtrue/icon-current-color";
const path = "src/app/page.tsx";

const svg = (body: string, attrs = 'className="size-5"') =>
  `<svg ${attrs} viewBox="0 0 24 24">${body}</svg>`;
const line = '<path fill="none" stroke="#111" d="M1 1L12 12" />';

test("names the paint that should follow the text color once per monochrome icon", () => {
  const result = lint(rule, {
    [path]: page(
      [
        svg(line + line),
        svg("<path />", 'width={16} height="16" fill="white"'),
        svg(
          '<g fill="#000"><circle /><rect fill="#000000"/></g>',
          'class="h-6 w-6"',
        ),
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([
    'stroke="#111" keeps this icon from following the text color. Use stroke="currentColor" on the icon’s painted shapes.',
    expect.stringContaining('Use fill="currentColor"'),
    expect.stringContaining('Use fill="currentColor"'),
  ]);
});

test("leaves stroked shapes with an implicit black fill alone", () => {
  const result = lint(rule, {
    [path]: page(
      [
        svg('<rect width="10" height="10" stroke="#f00" />'),
        svg('<g stroke="#f00"><circle cx="8" cy="8" r="6" /></g>'),
        svg('<path d="M1 1L12 12H1Z" />', 'className="size-5" stroke="#f00"'),
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([]);
});

test("still checks strokes on lines and shapes that inherit fill none", () => {
  const result = lint(rule, {
    [path]: page(
      [
        svg('<line x2="10" y2="10" stroke="#f00" />'),
        svg('<g fill="none"><rect width="10" height="10" stroke="#f00" /></g>'),
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([
    expect.stringContaining('Use stroke="currentColor"'),
    expect.stringContaining('Use stroke="currentColor"'),
  ]);
});

test("recognizes an unsized icon component and leaves named brands alone", () => {
  const icon = svg(line, "");
  expect(
    lint(rule, {
      [path]: `function CloseIcon(){return ${icon}} const BrandIcon=()=>${icon}; function Logo(){return ${svg(line)}}`,
    })[path],
  ).toHaveLength(1);
});

test("skips multicolor icons, artwork, CSS overrides and unresolved paints", () => {
  expect(
    lint(rule, {
      [path]: page(
        [
          svg(line + '<circle fill="#fff" />'),
          svg('<path fill="#fff" /><circle />'),
          svg('<circle fill="none" />', 'width="16" fill="black"'),
          svg('<path fill="currentColor" />'),
          svg(line + '<path stroke="currentColor" />'),
          svg('<path fill="url(#gradient)" />'),
          svg('<path fill="#1234" />'),
          svg("<path fill={color} />"),
          svg('<path style={{fill: color}} fill="#aaa" />'),
          svg('<path fill="#123" className="fill-current" />'),
          svg("<defs />" + line),
          svg("<title>Logo</title>" + line),
          svg(line, 'width="240" height="120"'),
          svg(line, 'className="size-4" aria-label="Company logo"'),
          svg(line, 'className="size-5" {...props}'),
          svg(line, 'className="size-5" style={{stroke:"currentColor"}}'),
          svg(line, ""),
        ].join("\n"),
      ),
    })[path],
  ).toStrictEqual([]);
});

test("reads icon sizes with custom class functions and spacing", () => {
  const body = svg(line, 'className={cx("size-10")}');
  expect(
    lint(rule, { [path]: page(body) }, { functions: ["cx"], spacing: 3 })[path],
  ).toHaveLength(1);
});

test("names only the stroke of a line, even with an inherited fill", () => {
  const result = lint(rule, {
    [path]: page(
      [
        svg(
          '<line stroke="#111" x2="10" y2="10" />',
          'className="size-5" fill="#111"',
        ),
        svg('<g fill="#fff"><line stroke="#f00" x2="10" y2="10" /></g>'),
        svg('<line fill="#111" x2="10" y2="10" />'),
        svg(
          '<line stroke="currentColor" x2="10" y2="10" />',
          'className="size-5" fill="#111"',
        ),
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([
    expect.stringContaining('Use stroke="currentColor"'),
    expect.stringContaining('Use stroke="currentColor"'),
  ]);
});

test("names both effective paints when one color supplies fill and stroke", () => {
  const result = lint(rule, {
    [path]: page(
      [
        svg('<g fill="#111"><circle stroke="#111111" r="8" /></g>'),
        svg(
          '<g fill="currentColor"><circle stroke="currentColor" r="8" /></g>',
        ),
        svg('<g fill="#111"><path /><path fill="none" stroke="#111" /></g>'),
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([
    expect.stringContaining(
      'Use fill="currentColor" and stroke="currentColor"',
    ),
    expect.stringContaining(
      'Use fill="currentColor" and stroke="currentColor"',
    ),
  ]);
});
