import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-layout-id-enter-exit";

const page = (body: string) =>
  `import { m } from "motion/react";\n\nexport default function Fixture() {\n  return ${body};\n}\n`;

test("reports initial and exit on a shared element", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<m.div layoutId="tab" initial={{ opacity: 0 }} exit={{ opacity: 0 }} />',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<m.div> has layoutId and initial. A shared element animates from the one it replaces, and initial runs over that animation. Remove initial.",
    "<m.div> has layoutId and exit. A shared element animates from the one it replaces, and exit runs over that animation. Remove exit.",
  ]);
});

test("leaves initial={false}, animate and elements without layoutId", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<m.div layoutId="tab" initial={false} animate={{ opacity: 1 }}><m.span initial={{ opacity: 0 }} exit={{ opacity: 0 }} /></m.div>',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves an element whose layoutId is built from the item of its list", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      `(
    <AnimatePresence initial={false} mode="popLayout">
      {characters.map((character) => (
        <m.span animate="animate" exit="exit" initial="initial" key={character.id} layoutId={character.id}>
          {character.label}
        </m.span>
      ))}
      {items.map((item) => (
        <Reorder.Item exit={{ opacity: 0 }} initial={{ opacity: 0 }} key={item.id} layoutId={\`item-\${item.id}\`} value={item} />
      ))}
    </AnimatePresence>
  )`,
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports a layoutId that another element in the file shares, or that every item of a list renders", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      `(
    <>
      <m.button layoutId={\`card-\${id}\`} />
      <AnimatePresence>
        {open && <m.div exit={{ opacity: 0 }} key={id} layoutId={\`card-\${id}\`} />}
      </AnimatePresence>
      {tabs.map((tab) => tab === active && <m.span initial={{ opacity: 0 }} key={tab} layoutId={\`indicator-\${group}\`} />)}
    </>
  )`,
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<m.div> has layoutId and exit. A shared element animates from the one it replaces, and exit runs over that animation. Remove exit.",
    "<m.span> has layoutId and initial. A shared element animates from the one it replaces, and initial runs over that animation. Remove initial.",
  ]);
});

test("leaves a layoutId written once, which no other element in the file shares", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      "<m.div exit={{ opacity: 0 }} initial={{ opacity: 0 }} layoutId={`description-${uniqueId}`} />",
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves an element that turns initial or exit off for the shared move", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      `(
    <>
      <m.div custom={handOff} exit="hidden" initial={handedTo ? false : "hidden"} layoutId="highlight" variants={fade} />
      <m.li exit={{ opacity: 0 }} initial={layoutId ? false : { opacity: 0 }} layoutId={layoutId} />
      <m.li exit={shared && { opacity: 0 }} layoutId="row" />
    </>
  )`,
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads namespaced names, valueless attributes and an empty file", () => {
  const result = lint(rule, {
    "src/app/empty.tsx": "",
    "src/app/page.tsx": page(
      '<svg:g xlink:href="#a"><m.div key layoutId initial={false} /></svg:g>',
    ),
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("leaves unrelated components with similarly named props", () => {
  expect(
    lint(rule, {
      "src/app/page.tsx": page(
        '<Chart layoutId="overview" initial="loading" exit="close" />',
      ),
      "src/app/other.tsx":
        'import { m } from "./charts"; export const figure = <m.div layoutId="figure" initial="empty" />;',
    }),
  ).toMatchObject({ "src/app/page.tsx": [], "src/app/other.tsx": [] });
});
