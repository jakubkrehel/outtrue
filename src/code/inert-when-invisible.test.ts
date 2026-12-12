import { JSDOM } from "jsdom";
import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/inert-when-invisible";

const page = (body: string) =>
  `import { cn } from "@/lib/cn";\nimport { m, motion } from "motion/react";\n\nexport default function Fixture({ a, b, isOpen, isVisible, label, show, style, variant }: { a: boolean; b: boolean; isOpen: boolean; isVisible: boolean; label: string; show: boolean; style: object; variant: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const react = (version: string) => ({
  "package.json": JSON.stringify({ dependencies: { react: version } }),
});

test("reports a control that fades out and keeps focus", () => {
  const result = lint(rule, {
    ...react("^19.2.0"),
    "src/app/page.tsx": page(
      [
        '<m.button animate={{ opacity: isOpen ? 0 : 1, scale: isOpen ? 0.75 : 1, x: isOpen ? 64 : 0 }} aria-label="Send message" type="button" />',
        "<motion.button animate={{ opacity: isVisible ? 1 : 0, scale: isVisible ? 1 : 0.5 }} aria-label={label} />",
        '<motion.a href="/docs" animate={{ opacity: show ? 1 : 0, y: show ? 0 : 8 }}>Docs</motion.a>',
        "<motion.input animate={isOpen ? { opacity: 0 } : { opacity: 1 }} />",
        "<motion.textarea animate={{ opacity: !isVisible ? 0 : 1 }} />",
        "<m.select animate={{ opacity: a && b ? 1 : 0 }} />",
        "<m.button animate={{ opacity: 0 as const }} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<m.button> fades to opacity 0 when isOpen is true but stays in the tab order, so keyboard focus can land on a button nobody sees. Add inert={!!isOpen}.",
    "<motion.button> fades to opacity 0 when isVisible is false but stays in the tab order, so keyboard focus can land on a button nobody sees. Add inert={!isVisible}.",
    "<motion.a> fades to opacity 0 when show is false but stays in the tab order, so keyboard focus can land on a link nobody sees. Add inert={!show}.",
    "<motion.input> fades to opacity 0 when isOpen is true but stays in the tab order, so keyboard focus can land on a field nobody sees. Add inert={!!isOpen}.",
    "<motion.textarea> fades to opacity 0 when !isVisible is true but stays in the tab order, so keyboard focus can land on a field nobody sees. Add inert={!isVisible}.",
    "<m.select> fades to opacity 0 when a && b is false but stays in the tab order, so keyboard focus can land on a field nobody sees. Add inert={!(a && b)}.",
    "<m.button> sits at opacity 0 but stays in the tab order, so keyboard focus can land on a button nobody sees. Add inert.",
  ]);
});

test("writes disabled before React 19, which drops a boolean inert", () => {
  const result = lint(rule, {
    ...react("^18.2.0"),
    "src/app/page.tsx": page(
      [
        "<m.button animate={{ opacity: isOpen ? 0 : 1 }} />",
        '<m.a href="/" animate={{ opacity: isOpen ? 0 : 1 }} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<m.button> fades to opacity 0 when isOpen is true but stays in the tab order, so keyboard focus can land on a button nobody sees. Add disabled={!!isOpen}.",
    "<m.a> fades to opacity 0 when isOpen is true but stays in the tab order, so keyboard focus can land on a link nobody sees. Remove it from the tab order with tabIndex={-1} while invisible.",
  ]);
});

test("leaves a control whose focus is handled", () => {
  const result = lint(rule, {
    ...react("^19.2.0"),
    "src/app/page.tsx": page(
      [
        "<motion.button animate={{ opacity: isVisible ? 1 : 0 }} inert={!isVisible} aria-label={label} />",
        "<m.button animate={{ opacity: isVisible ? 1 : 0 }} onFocus={() => {}} aria-label={label} />",
        "<motion.button animate={{ opacity: isOpen ? 1 : 0 }} tabIndex={isOpen ? 0 : -1} />",
        "<motion.button animate={{ opacity: isOpen ? 1 : 0 }} whileFocus={{ opacity: 1 }} />",
        "<motion.button animate={{ opacity: isOpen ? 0.5 : 1 }} disabled={isOpen} />",
        "<motion.button animate={{ opacity: isOpen ? 0 : 1 }} disabled={isOpen} />",
        "<motion.button {...style} animate={{ opacity: show ? 1 : 0 }} />",
        "<div inert={!show}><motion.button animate={{ opacity: show ? 1 : 0 }} /></div>",
        '<div aria-hidden="true"><motion.button animate={{ opacity: show ? 1 : 0 }} /></div>',
        "<div onFocus={() => {}}><span><m.button animate={isVisible ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.9 }} /></span></div>",
        '<motion.button className={cn(!show && "invisible")} animate={{ opacity: show ? 1 : 0 }} />',
        '<motion.button className="max-sm:hidden" animate={{ opacity: show ? 1 : 0 }} />',
        '<motion.button animate={{ opacity: 0, transitionEnd: { display: "none" } }} />',
        '<motion.button animate={{ opacity: show ? 1 : 0, visibility: show ? "visible" : "hidden" }} />',
        "<motion.button animate={{ opacity: show ? 1 : 0 }} style={style} />",
        "<motion.button animate={show ? { opacity: 1 } : { opacity: 0, ...style }} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves what is not focusable or never fades to 0", () => {
  const result = lint(rule, {
    ...react("^19.2.0"),
    "src/app/page.tsx": page(
      [
        '<motion.div animate={{ opacity: isOpen ? 1 : 0 }}><a href="/x">x</a></motion.div>',
        "<motion.a animate={{ opacity: isOpen ? 0 : 1 }} />",
        "<motion.button animate={variant} />",
        "<motion.button animate={{ opacity: isOpen ? 0.4 : 1 }} />",
        "<motion.button initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />",
        "<motion.button animate={{ opacity: isOpen ? 1 : show ? 1 : 0 }} />",
        "<button animate={{ opacity: 0 }} />",
        "<Button animate={{ opacity: 0 }} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("adds inert after animate", () => {
  const before = page(
    '<m.button animate={{ opacity: isVisible ? 1 : 0 }} type="button" />',
  );
  const after = page(
    '<m.button animate={{ opacity: isVisible ? 1 : 0 }} inert={!isVisible} type="button" />',
  );

  expect(fixed(rule, before, undefined, react("19.2.3"))).toBe(after);
});

test("adds disabled before React 19 and nothing when the version is unknown", () => {
  const before = page(
    '<m.button animate={{ opacity: isOpen ? 0 : 1 }} type="button" />',
  );

  expect(fixed(rule, before, undefined, react("18.3.1"))).toBe(
    page(
      '<m.button animate={{ opacity: isOpen ? 0 : 1 }} disabled={!!isOpen} type="button" />',
    ),
  );
  expect(fixed(rule, before)).toBe(before);
});

test("shows a control that hover reveals on focus as well, and adds no inert", () => {
  const code = page(
    [
      "<div onMouseEnter={() => {}}><m.button animate={{ opacity: show ? 1 : 0 }} /></div>",
      "<m.button animate={{ opacity: isHovered ? 1 : 0 }} />",
      "<m.button animate={{ opacity: 0 }} whileHover={{ opacity: 1 }} />",
    ].join("\n      "),
  );

  expect(
    lint(rule, { ...react("^19.2.0"), "src/app/page.tsx": code })[
      "src/app/page.tsx"
    ],
  ).toStrictEqual([
    "<m.button> fades to opacity 0 when show is false but stays in the tab order, so keyboard focus can land on a button nobody sees. Show it on focus as well, with whileFocus={{ opacity: 1 }}.",
    "<m.button> fades to opacity 0 when isHovered is false but stays in the tab order, so keyboard focus can land on a button nobody sees. Show it on focus as well, with whileFocus={{ opacity: 1 }}.",
    "<m.button> sits at opacity 0 but stays in the tab order, so keyboard focus can land on a button nobody sees. Show it on focus as well, with whileFocus={{ opacity: 1 }}.",
  ]);
  expect(fixed(rule, code, undefined, react("^19.2.0"))).toBe(code);
});

test("leaves a control another gesture reveals or that is meant to be focused unseen", () => {
  const result = lint(rule, {
    ...react("^19.2.0"),
    "src/app/page.tsx": page(
      [
        "<m.button animate={{ opacity: 0 }} whileInView={{ opacity: 1 }} />",
        "<m.button animate={{ opacity: 0 }} whileTap={variant} />",
        '<motion.input type="checkbox" className="peer absolute inset-0" animate={{ opacity: 0 }} />',
        '<motion.input type="radio" className="peer/plan absolute inset-0" animate={{ opacity: 0 }} />',
        '<motion.button className="sr-only focus:not-sr-only" animate={{ opacity: show ? 1 : 0 }} />',
        "<fieldset disabled={!show}><m.button animate={{ opacity: show ? 1 : 0 }} /></fieldset>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves hidden fields, links without a destination and unrelated components", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<motion.input type="hidden" animate={{ opacity: 0 }} />',
        "<motion.a href={null} animate={{ opacity: 0 }} />",
        "{items.map(m => <m.button animate={{ opacity: 0 }} />)}",
      ].join("\n"),
    ),
    "src/app/other.tsx":
      'import * as m from "./menu"; export const Item = () => <m.button animate={{ opacity: 0 }} />;',
  });
  expect(Object.values(result).flat()).toHaveLength(0);
});

test("never evaluates a condition twice when fixing a fade", () => {
  const before = page(
    [
      "<m.button animate={{ opacity: next() ? 0 : 1 }} />",
      "<motion.input animate={items[index++] ? { opacity: 1 } : { opacity: 0 }} />",
    ].join("\n"),
  );
  expect(fixed(rule, before, undefined, react("19.2.3"))).toBe(before);
});

test("keeps invisible form values in the submitted data", () => {
  const fields =
    '<form><motion.input name="sku" value="abc" animate={{ opacity: 0 }} /><m.textarea name="note" animate={{ opacity: 0 }}>Hi</m.textarea><m.select name="qty" animate={{ opacity: 0 }}><option>2</option></m.select></form>';
  const code = page(fields);
  for (const version of ["18.3.1", "19.2.0"]) {
    const output = fixed(rule, code, undefined, react(version));
    expect(output).toBe(code);
    const markup = output
      .slice(output.indexOf("<form>"), output.indexOf("</form>") + 7)
      .replaceAll(/(?:motion|m)\./g, "")
      .replaceAll(" animate={{ opacity: 0 }}", "");
    const { window } = new JSDOM(markup);
    const form = window.document.querySelector("form");
    expect(form).not.toBeNull();
    expect(
      Object.fromEntries(new window.FormData(form ?? undefined)),
    ).toStrictEqual({ sku: "abc", note: "Hi", qty: "2" });
    window.close();
  }
});

test("keeps numeric and logical opacity conditions boolean in JSX", () => {
  const before = page(`<motion.button animate={{ opacity: count ? 0 : 1 }} />
<motion.button animate={{ opacity: !count ? 1 : 0 }} />
<motion.button animate={{ opacity: show && count ? 0 : 1 }} />`);
  for (const [version, prop] of [
    ["19.2.0", "inert"],
    ["18.3.1", "disabled"],
  ] as const) {
    const after = fixed(rule, before, undefined, react(version));
    expect(after).toContain(`${prop}={!!count}`);
    expect(after).toContain(`${prop}={!(!count)}`);
    expect(after).toContain(`${prop}={!!(show && count)}`);
  }
});

test("does not add unsupported inert props to React 18 links", () => {
  const before = page(
    '<motion.a href="/" animate={{ opacity: show ? 0 : 1 }} />',
  );
  expect(fixed(rule, before, undefined, react("18.3.1"))).toBe(before);
  expect(fixed(rule, before, undefined, react("19.2.0"))).toContain(
    "inert={!!show}",
  );
});
