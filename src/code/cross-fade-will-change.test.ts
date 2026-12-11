import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/cross-fade-will-change";

const page = (body: string) =>
  `import { AnimatePresence, m } from "motion/react";\n\nexport default function Fixture({ on, className }: { on: boolean; className: string }) {\n  return (\n    <AnimatePresence mode="popLayout">\n      ${body}\n    </AnimatePresence>\n  );\n}\n`;

const swap = (wrapper: string, icon: string) =>
  `{on ? (\n        <m.div key="pause" className="${wrapper}" initial={{ opacity: 0, scale: 0.25 }} animate={{ opacity: 1, scale: 1 }}>\n          <IconPause className="${icon}" />\n        </m.div>\n      ) : null}`;

test("reports a swapped icon and its wrapper without will-change-transform", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(swap("flex size-6", "size-5")),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<m.div> scales <IconPause> in and out without will-change-transform, so the icon shifts by a pixel as it scales. Add will-change-transform to its className.",
    "<IconPause> cross-fades inside <AnimatePresence> without will-change-transform, so it shifts by a pixel as it scales. Add will-change-transform to its className.",
  ]);
});

test("accepts the class on both, and reports the one that lacks it", () => {
  expect(
    lint(rule, {
      "src/app/page.tsx": page(
        swap("flex will-change-transform", "size-5 will-change-transform"),
      ),
    })["src/app/page.tsx"],
  ).toHaveLength(0);

  expect(
    lint(rule, {
      "src/app/page.tsx": page(swap("flex will-change-transform", "size-5")),
    })["src/app/page.tsx"],
  ).toHaveLength(1);
});

test("accepts will-change set through style", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<m.span key="check" style={{ willChange: "transform" }} initial={{ scale: 0.25 }}><IconCheck className="size-4" style={{ willChange: "transform" }} /></m.span>',
        '<m.span key="copy" style={{ willChange }} initial={{ scale: 0.25 }}><IconCopy className="size-4" style={style} /></m.span>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads the targets held in module constants", () => {
  const result = lint(rule, {
    "src/app/page.tsx": `import { AnimatePresence, m } from "motion/react";\n\nconst HIDDEN = { filter: "blur(4px)", opacity: 0, scale: 0.25 } as const;\n\nexport default function Fixture({ copied }: { copied: boolean }) {\n  return (\n    <AnimatePresence initial={false} mode="popLayout">\n      <m.span key={copied ? "check" : "copy"} className="flex" initial={HIDDEN} exit={HIDDEN}>\n        <IconCopy className="size-4 will-change-transform" />\n      </m.span>\n    </AnimatePresence>\n  );\n}\n`,
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<m.span> scales <IconCopy> in and out without will-change-transform, so the icon shifts by a pixel as it scales. Add will-change-transform to its className.",
  ]);
});

test("leaves what is not a keyed icon swap", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<m.div key="panel" initial={{ scale: 0.9 }}><Panel /></m.div>',
        "<m.div initial={{ scale: 0.9 }}><IconPause /></m.div>",
        '<m.div key="fade" initial={{ opacity: 0 }}><IconPause /></m.div>',
        '<m.div key="passed" className={className} initial={{ scale: 0.9 }}><IconPause className={className} /></m.div>',
        '<m.div key="own" className="will-change-transform" initial={{ scale: 0.9 }}><CopyIcon copied={on} /></m.div>',
        '<m.div key="two" initial={{ scale: 0.9 }}><IconPause /><IconPlay /></m.div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads icons passed through the listed props", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx":
        'export default function Fixture() {\n  return (\n    <AnimatedIcon\n      activeIcon={<IconPause className="size-4" />}\n      idleIcon={<IconPlay className="size-4 will-change-transform" />}\n      label={<IconPause />}\n      pendingIcon={<CopyIcon />}\n    />\n  );\n}\n',
    },
    { props: ["activeIcon", "idleIcon", "pendingIcon"] },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<IconPause> is swapped through activeIcon without will-change-transform, so it shifts by a pixel as it scales. Add will-change-transform to its className.",
  ]);
});
