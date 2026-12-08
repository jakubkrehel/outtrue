import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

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
