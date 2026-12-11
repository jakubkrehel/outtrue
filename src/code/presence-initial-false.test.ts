import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/presence-initial-false";

const page = (body: string, top = "") =>
  `import { AnimatePresence, m, motion } from "motion/react";\n${top}\nexport default function Fixture({ active, isOpen, step, words, index }: { active: boolean; isOpen: boolean; step: number; words: string[]; index: number }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a ternary swap that animates in on mount", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<AnimatePresence mode="wait">{isOpen ? <motion.div key="close" initial={{ opacity: 0, rotate: -90 }} animate={{ opacity: 1, rotate: 0 }} exit={{ opacity: 0, rotate: 90 }} /> : <motion.div key="chat" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} />}</AnimatePresence>',
        '<AnimatePresence>{step === 1 ? <m.p key="one" initial="hidden" animate="shown" /> : step === 2 ? <m.p key="two" /> : <m.p key={"three"} />}</AnimatePresence>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    '<AnimatePresence> swaps <motion.div key="close"> and <motion.div key="chat"> without initial={false}, so the first one animates in every time this mounts. Add initial={false} to <AnimatePresence>.',
    '<AnimatePresence> swaps <m.p key="one">, <m.p key="two"> and <m.p key={"three"}> without initial={false}, so the first one animates in every time this mounts. Add initial={false} to <AnimatePresence>.',
  ]);
});

test("reports a popLayout child keyed by state", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<AnimatePresence mode="popLayout"><motion.span key={active ? "active" : "inactive"} initial={hidden} animate={shown} exit={hidden} className="inline-flex" /></AnimatePresence>',
        '<AnimatePresence mode="popLayout">\n        {/* the step */}\n        <motion.div key={step} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} />\n      </AnimatePresence>',
      ].join("\n      "),
      "\nconst hidden = { opacity: 0, scale: 0.25 } as const;\nconst shown = { opacity: 1, scale: 1 };\n",
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    '<AnimatePresence> swaps <motion.span key={active ? "active" : "inactive"}> by its key without initial={false}, so the first one animates in every time this mounts. Add initial={false} to <AnimatePresence>.',
    "<AnimatePresence> swaps <motion.div key={step}> by its key without initial={false}, so the first one animates in every time this mounts. Add initial={false} to <AnimatePresence>.",
  ]);
});

test("reads an initial held in a constant of the component", () => {
  const result = lint(rule, {
    "src/app/page.tsx": `import { AnimatePresence, m } from "motion/react";\n\nexport function Copy({ copied, hidden: shown }: { copied: boolean; hidden: object }) {\n  const hidden = { opacity: 0, filter: "blur(4px)" };\n  return (\n    <>\n      <AnimatePresence mode="popLayout">{copied ? <m.span key="check" initial={hidden} /> : <m.span key="copy" initial={hidden} />}</AnimatePresence>\n      <AnimatePresence mode="popLayout">{copied ? <m.span key="check" initial={shown} /> : <m.span key="copy" initial={shown} />}</AnimatePresence>\n    </>\n  );\n}\n`,
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    '<AnimatePresence> swaps <m.span key="check"> and <m.span key="copy"> without initial={false}, so the first one animates in every time this mounts. Add initial={false} to <AnimatePresence>.',
  ]);
});

test("leaves a presence that sets initial, mounts one child or cannot be read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<AnimatePresence initial={false} mode="popLayout">{isOpen ? <m.span key="check" initial={{ opacity: 0 }} /> : <m.span key="copy" initial={{ opacity: 0 }} />}</AnimatePresence>',
        '<AnimatePresence initial={active}>{isOpen ? <m.span key="check" initial={{ opacity: 0 }} /> : <m.span key="copy" initial={{ opacity: 0 }} />}</AnimatePresence>',
        '<AnimatePresence>{isOpen && <motion.div key="panel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />}</AnimatePresence>',
        '<AnimatePresence mode="wait"><motion.h1 key={words[index]} initial={{ opacity: 0, y: -50 }} animate={{ opacity: 1, y: 0 }} /></AnimatePresence>',
        "<AnimatePresence><motion.h1 key={index} initial={{ opacity: 0 }} /></AnimatePresence>",
        '<AnimatePresence mode="popLayout"><m.div key={step} initial={active ? { opacity: 0, y: 32 } : false} animate={{ opacity: 1, y: 0 }} /></AnimatePresence>',
        '<AnimatePresence mode="popLayout"><m.div key="static" initial={{ opacity: 0 }} /></AnimatePresence>',
        '<AnimatePresence>{step === 1 ? <Intro key="intro" /> : <Form key="form" />}</AnimatePresence>',
        "<AnimatePresence>{words.map((word) => <motion.li key={word} initial={{ opacity: 0 }} animate={{ opacity: 1 }} />)}</AnimatePresence>",
        '<AnimatePresence>{isOpen ? <m.span key="check" /> : <m.span key="copy" />}</AnimatePresence>',
        '<AnimatePresence>{isOpen ? <m.span key="check" initial={false} /> : <m.span key="copy" initial={{ opacity: 0 }} />}</AnimatePresence>',
        '<AnimatePresence>{isOpen ? <m.span initial={{ opacity: 0 }} /> : <m.span key="copy" initial={{ opacity: 0 }} />}</AnimatePresence>',
        '<AnimatePresence>{isOpen ? <m.span key="a" initial={{ opacity: 0 }} /> : null}</AnimatePresence>',
        '<AnimatePresence>{isOpen ? <m.span key="a" initial={enter()} /> : <m.span key="b" initial={{ opacity: 0 }} />}</AnimatePresence>',
        '<AnimatePresence {...words}>{isOpen ? <m.span key="a" initial={{ opacity: 0 }} /> : <m.span key="b" />}</AnimatePresence>',
        '<AnimatePresence mode="popLayout"><motion.div key={step} initial={{}} /></AnimatePresence>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves an initial it cannot see", () => {
  const result = lint(rule, {
    "src/app/page.tsx": `import { AnimatePresence, m } from "motion/react";\n\nimport { hidden } from "./motion";\n\nexport function Copy({ copied, enter }: { copied: boolean; enter: object }) {\n  let later = { opacity: 0 };\n  return (\n    <>\n      <AnimatePresence>{copied ? <m.span key="a" initial={hidden} /> : <m.span key="b" initial={hidden} />}</AnimatePresence>\n      <AnimatePresence>{copied ? <m.span key="a" initial={enter} /> : <m.span key="b" />}</AnimatePresence>\n      <AnimatePresence>{copied ? <m.span key="a" initial={later} /> : <m.span key="b" />}</AnimatePresence>\n      <AnimatePresence>{copied ? <m.span key="a" initial={missing} /> : <m.span key="b" />}</AnimatePresence>\n    </>\n  );\n}\n`,
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("adds initial={false} to the presence", () => {
  expect(
    fixed(
      rule,
      page(
        '<AnimatePresence mode="wait">{isOpen ? <motion.div key="a" initial={{ opacity: 0 }} /> : <motion.div key="b" initial={{ opacity: 0 }} />}</AnimatePresence>',
      ),
    ),
  ).toBe(
    page(
      '<AnimatePresence initial={false} mode="wait">{isOpen ? <motion.div key="a" initial={{ opacity: 0 }} /> : <motion.div key="b" initial={{ opacity: 0 }} />}</AnimatePresence>',
    ),
  );
});

test("reads a non-breaking space beside the keyed child the same in both linters", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<AnimatePresence mode="popLayout">\n        &nbsp;\n        <motion.div key={step} initial={{ opacity: 0 }} animate={{ opacity: 1 }} />\n      </AnimatePresence>',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<AnimatePresence> swaps <motion.div key={step}> by its key without initial={false}, so the first one animates in every time this mounts. Add initial={false} to <AnimatePresence>.",
  ]);
});

test("does not suppress an entrance when the key stays the same", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<AnimatePresence>{isOpen ? <m.span key="a" initial={{ opacity: 0 }} /> : <m.span key={"a"} />}</AnimatePresence>',
        '<AnimatePresence mode="popLayout"><m.span key={fixedKey} initial={{ opacity: 0 }} /></AnimatePresence>',
      ].join("\n"),
      'const fixedKey = "label";',
    ),
  });
  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("keeps an intentional sibling entrance when another child swaps", () => {
  const before = page(
    '<AnimatePresence><m.h1 key="hero" initial={{ opacity: 0 }} animate={{ opacity: 1 }} />{isOpen ? <m.span key="a" initial={{ opacity: 0 }} /> : <m.span key="b" />}</AnimatePresence>',
  );
  expect(fixed(rule, before)).toBe(before);
});
