import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/keyed-presence-children";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a branch with no key", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<AnimatePresence>{open ? <m.div /> : <m.span key="closed" />}</AnimatePresence>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<m.div> is one branch of a ternary in <AnimatePresence> and has no key, so AnimatePresence sees one child that never leaves and skips the exit. Add a key that differs from the other branch.",
  ]);
});

test("leaves keyed branches and a single child", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<AnimatePresence>{open ? <m.div key="a" /> : <m.div key="b" />}</AnimatePresence>',
        "<AnimatePresence>{open && <m.div />}</AnimatePresence>",
        "<div>{open ? <m.div /> : <m.span />}</div>",
        "<AnimatePresence>{open ? <m.div /> : null}</AnimatePresence>",
        "<AnimatePresence>{open ? <m.div {...a} /> : <m.div {...b} />}</AnimatePresence>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
