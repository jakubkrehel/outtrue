import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/overlay-fits-viewport";

const page = (body: string) =>
  `export default function Fixture(props: { children?: React.ReactNode; items: { id: string; text: string }[] }) {\n  const { children } = props;\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

const tailwind = (range: string) => ({
  "package.json": JSON.stringify({ devDependencies: { tailwindcss: range } }),
});

const SCROLL = "overflow-y-auto overscroll-contain";

const centered = (classes: string, element: string, scroll = SCROLL) =>
  `fixed ${classes} centers this ${element} with no height cap, so once it is taller than the viewport its top and bottom are cut off and can't be scrolled to. Add max-h-[calc(100dvh-2rem)] ${scroll}.`;

const wrapped = (fill: string, center: string, fix: string) =>
  `fixed ${fill} with ${center} can't scroll, so a child taller than the viewport is cut off at both ends. Add ${SCROLL} and write ${fix}.`;

const bottom = (fill: string, center: string) =>
  `fixed ${fill} with ${center} can't scroll, so the bottom of a child taller than the viewport is cut off. Add ${SCROLL}.`;

test("reports a fixed panel centered with a translate and no height cap", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="fixed top-1/2 left-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl bg-white p-6">{children}</div>',
        '<Dialog.Popup className="fixed top-[50%] left-[50%] w-[min(100%-2rem,28rem)] translate-x-[-50%] translate-y-[-50%] p-6">{children}</Dialog.Popup>',
        '<motion.nav className="fixed top-1/2 right-6 flex -translate-y-1/2 flex-col gap-2 max-lg:hidden">{props.items.map((item) => <a key={item.id} href={`#${item.id}`}>{item.text}</a>)}</motion.nav>',
        '<div className="fixed top-1/2 left-1/2 -translate-1/2 p-6"><h2>Delete</h2><div className="flex gap-2"><button type="button">Cancel</button></div></div>',
        '<div className="fixed top-1/2 -translate-y-1/2 overscroll-contain p-6">{children}</div>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    centered("top-1/2 -translate-y-1/2", "<div>"),
    centered("top-[50%] translate-y-[-50%]", "<Dialog.Popup>"),
    centered("top-1/2 -translate-y-1/2", "<motion.nav>"),
    centered("top-1/2 -translate-1/2", "<div>"),
    centered("top-1/2 -translate-y-1/2", "<div>", "overflow-y-auto"),
  ]);
});

test("reports a fixed wrapper that centers a child it cannot scroll to", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><div className="w-full max-w-lg rounded-xl bg-white p-6">{children}</div></div>',
        '<div className="fixed inset-0 grid place-items-center">{children}</div>',
        '<div className="fixed inset-y-0 flex flex-col justify-center">{children}</div>',
        '<div className="fixed top-0 bottom-0 grid content-center"><Card>{children}</Card></div>',
        '<div className="fixed inset-0 grid items-center">{children}</div>',
        '<div className="fixed inset-0 grid place-items-center place-content-center">{children}</div>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    wrapped("inset-0", "items-center", "[align-items:safe_center]"),
    bottom("inset-0", "place-items-center"),
    wrapped("inset-y-0", "justify-center", "[justify-content:safe_center]"),
    wrapped("top-0 bottom-0", "content-center", "[align-content:safe_center]"),
    bottom("inset-0", "items-center"),
    wrapped("inset-0", "place-content-center", "[place-content:safe_center]"),
  ]);
});

test("writes the safe alignment class from Tailwind 4.1", () => {
  const code = page(
    [
      '<div className="fixed inset-0 flex items-center justify-center">{children}</div>',
      '<div className="fixed inset-0 grid place-content-center">{children}</div>',
    ].join("\n      "),
  );

  expect(
    lint(rule, { ...tailwind("^4.1.0"), [path]: code })[path],
  ).toStrictEqual([
    wrapped("inset-0", "items-center", "items-center-safe"),
    wrapped("inset-0", "place-content-center", "place-content-center-safe"),
  ]);
  expect(
    lint(rule, { ...tailwind("^4.0.0"), [path]: code })[path],
  ).toStrictEqual([
    wrapped("inset-0", "items-center", "[align-items:safe_center]"),
    wrapped("inset-0", "place-content-center", "[place-content:safe_center]"),
  ]);
});

test("leaves overlays that cap their height or scroll", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="fixed top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-full max-w-md -translate-1/2 overflow-y-auto p-6">{children}</div>',
        '<div className="fixed inset-0 flex items-center-safe justify-center overflow-y-auto p-4">{children}</div>',
        '<div className="fixed top-1/2 left-1/2 size-10 -translate-1/2 animate-spin rounded-full border-2" />',
        '<div className="fixed inset-0 flex items-center justify-center"><div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto">{children}</div></div>',
        '<div className="fixed inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl">{children}</div>',
        '<div className="fixed top-1/2 left-1/2 -translate-1/2 sm:max-h-96">{children}</div>',
        '<div className="fixed inset-0 flex items-center justify-center" style={{ overflowY: "auto" }}>{children}</div>',
        '<dialog className="fixed top-1/2 -translate-y-1/2">{children}</dialog>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves what is never taller than the viewport and what it cannot read", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="pointer-events-none fixed top-1/2 left-1/2 -translate-1/2 rounded-full bg-black/80 px-3 py-1 text-sm text-white">Copied</div>',
        '<DialogContent className={cn("fixed top-1/2 left-1/2 -translate-1/2", props.className)}>{children}</DialogContent>',
        '<div className="fixed top-1/2 left-1/2 -translate-1/2">Saved</div>',
        '<div className="fixed inset-0 flex items-center justify-center bg-black/50"><Spinner /></div>',
        '<div className="fixed inset-0 flex items-center justify-center"><p className="text-white">Loading</p></div>',
        '<div className="pointer-events-none fixed inset-0 flex items-center justify-center"><div className="pointer-events-auto">{children}</div></div>',
        '<div className="fixed top-1/2 bottom-4 -translate-y-1/2">{children}</div>',
        '<div className="sm:fixed sm:top-1/2 sm:-translate-y-1/2">{children}</div>',
        '<div className="fixed inset-0 bg-black/50" />',
        '<div className="fixed inset-0 flex items-center justify-center"><div className="absolute inset-x-0 top-0">{children}</div></div>',
        '<button type="button" className="fixed top-1/2 right-0 -translate-y-1/2 rotate-90">{children}</button>',
        '<a href="/" className="fixed top-1/2 left-4 -translate-y-1/2">{children}</a>',
        '<div className="fixed top-1/2 left-1/2 -translate-1/2"><div className={cn("max-h-96 overflow-y-auto", props.className)}>{children}</div></div>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});
