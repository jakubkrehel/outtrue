import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-hidden-live-region";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a live region that is always hidden", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div role="status" className="hidden">{props.className}</div>',
        '<p aria-live="polite" hidden>{props.className}</p>',
        '<div role="alert" className={cn("invisible", "text-sm")} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    'hidden takes this role="status" region out of the accessibility tree, so its updates are never announced. Write sr-only to hide it from sight only.',
    'hidden takes this aria-live="polite" region out of the accessibility tree, so its updates are never announced. Write sr-only to hide it from sight only.',
    'invisible takes this role="alert" region out of the accessibility tree, so its updates are never announced. Write sr-only to hide it from sight only.',
  ]);
});

test("leaves sr-only, a conditional class and other elements", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div role="status" className="sr-only" />',
        '<div role="status" className={cn(props.className && "hidden")} />',
        '<div role="status" className="md:hidden" />',
        '<div aria-live="off" className="hidden" />',
        '<div className="hidden" />',
        '<p aria-live="polite" hidden={!props.className} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
