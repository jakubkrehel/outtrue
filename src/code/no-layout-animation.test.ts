import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-layout-animation";

const page = (body: string) =>
  `import { cn } from "@/lib/utils";\nimport { motion } from "motion/react";\n\n${body}`;

const messages = (code: string, options?: Record<string, unknown>) =>
  lint(rule, { "src/app/page.tsx": code }, options)["src/app/page.tsx"];

test("reports a transition list on a size that a state changes", () => {
  expect(
    messages(
      page(
        'export const Gap = () => <div className="relative w-(--sidebar-width) transition-[width] duration-200 ease-linear group-data-[collapsible=offcanvas]:w-0" />;\n',
      ),
    ),
  ).toStrictEqual([
    "transition-[width] animates width, which runs layout on every frame. Animate scale or clip-path instead, or give the element Motion's layout prop.",
  ]);
});

test("reports a position and a size changed through a condition", () => {
  expect(
    messages(
      page(
        'export const Container = ({ side }) => (\n  <div\n    className={cn(\n      "fixed inset-y-0 w-(--sidebar-width) transition-[left,right,width] md:flex",\n      side === "left"\n        ? "left-0 group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)]"\n        : "right-0 group-data-[collapsible=offcanvas]:right-[calc(var(--sidebar-width)*-1)]",\n      "group-data-[collapsible=icon]:w-(--sidebar-width-icon)",\n    )}\n  />\n);\n',
      ),
    ),
  ).toStrictEqual([
    "transition-[left,right,width] animates left, right and width, which run layout on every frame. Move the element with translate and resize it with scale or clip-path instead, or give it Motion's layout prop.",
  ]);
});

test("reports a margin, a max-height and a padding by what each needs", () => {
  expect(
    messages(
      page(
        'export const Main = () => <main className="transition-[margin,opacity] md:peer-data-[state=collapsed]:ml-2" />;\nexport const Panel = ({ open }) => <div className={cn("max-h-0 overflow-hidden transition-[max-height]", open && "max-h-96")} />;\nexport const Row = () => <div className="px-2 transition-[padding] hover:px-4" />;\n',
      ),
    ),
  ).toStrictEqual([
    "transition-[margin,opacity] animates margin, which runs layout on every frame. Move the element with translate instead.",
    "transition-[max-height] animates max-height, which runs layout on every frame. Animate height to a measured value instead.",
    "transition-[padding] animates padding, which runs layout on every frame. Animate transform, opacity or clip-path instead, or give the element Motion's layout prop.",
  ]);
});

test("reports a size that its style changes", () => {
  expect(
    messages(
      page(
        'export const Progress = ({ value }) => <div className="h-1 transition-[width]" style={{ width: `${value}%` }} />;\nexport const Fill = ({ value }) => <div className="h-1 w-(--fill) transition-[width]" style={{ "--fill": `${value}%` }} />;\n',
      ),
    ),
  ).toStrictEqual([
    "transition-[width] animates width, which runs layout on every frame. Animate scale or clip-path instead, or give the element Motion's layout prop.",
    "transition-[width] animates width, which runs layout on every frame. Animate scale or clip-path instead, or give the element Motion's layout prop.",
  ]);
});

test("reads sizes toggled through objects, templates and the class attribute", () => {
  expect(
    messages(
      page(
        'export const A = ({ open }) => <div className={cn("transition-[width]", { "w-60": open, "w-0": !open })} />;\nexport const B = ({ open }) => <div className={`transition-[margin-left] ${open ? "ml-60" : "ml-0"}`} />;\nexport const C = () => <div class="inset-x-0 transition-[left] data-closed:-left-60" />;\n',
      ),
    ),
  ).toStrictEqual([
    "transition-[width] animates width, which runs layout on every frame. Animate scale or clip-path instead, or give the element Motion's layout prop.",
    "transition-[margin-left] animates margin-left, which runs layout on every frame. Move the element with translate instead.",
    "transition-[left] animates left, which runs layout on every frame. Move the element with translate instead.",
  ]);
});

test("reports a pseudo-element underline that grows its width", () => {
  expect(
    messages(
      page(
        'export const Link = () => <a className="relative after:absolute after:w-0 after:transition-[width] hover:after:w-full" />;\n',
      ),
    ),
  ).toStrictEqual([
    "after:transition-[width] animates width, which runs layout on every frame. Animate scale or clip-path instead, or give the element Motion's layout prop.",
  ]);
});

test("reports Motion targets that change a layout property", () => {
  expect(
    messages(
      page(
        'const variants = { open: { left: 0 }, closed: { left: -240 } };\n\nexport const Toolbar = ({ isOpen }) => <motion.div animate={{ width: isOpen ? "300px" : "98px" }} />;\nexport const Bar = () => <motion.div initial={{ width: "0%" }} animate={{ width: "100%" }} exit={{ width: "0%" }} className="h-1" />;\nexport const Drawer = ({ isOpen }) => <motion.aside variants={variants} animate={isOpen ? "open" : "closed"} />;\nexport const Card = () => <motion.div whileHover={{ marginTop: -4, paddingLeft: 12 }} />;\n',
      ),
    ),
  ).toStrictEqual([
    "animate changes left on <motion.aside>, which runs layout on every frame. Animate x instead.",
    "animate changes width on <motion.div>, which runs layout on every frame. Animate scaleX or clipPath instead, or set the size in className and add the layout prop.",
    "animate and exit change width on <motion.div>, which runs layout on every frame. Animate scaleX or clipPath instead, or set the size in className and add the layout prop.",
    "whileHover changes marginTop on <motion.div>, which runs layout on every frame. Animate y instead.",
    "whileHover changes paddingLeft on <motion.div>, which runs layout on every frame. Set the padding in className and add the layout prop instead.",
  ]);
});

test("reports Motion keyframes that change a layout property", () => {
  expect(
    messages(
      page(
        "export const Bar = () => <motion.div animate={{ width: [0, 120, 80] }} />;\nexport const Pulse = () => <motion.div whileInView={{ marginTop: [null, -8, 0] }} />;\n",
      ),
    ),
  ).toStrictEqual([
    "animate changes width on <motion.div>, which runs layout on every frame. Animate scaleX or clipPath instead, or set the size in className and add the layout prop.",
    "whileInView changes marginTop on <motion.div>, which runs layout on every frame. Animate y instead.",
  ]);
});

test("names an inner element for spacing that collapses with a height", () => {
  expect(
    messages(
      page(
        'export const Row = () => <motion.li initial={{ height: 0, marginBottom: 0 }} animate={{ height: "auto", marginBottom: 8 }} exit={{ height: 0, marginBottom: 0 }} />;\nexport const Panel = ({ open }) => <motion.div animate={{ height: open ? "auto" : 0, padding: open ? 16 : 0, marginLeft: open ? 8 : 0 }} />;\n',
      ),
    ),
  ).toStrictEqual([
    "animate and exit change marginBottom on <motion.li>, which runs layout on every frame. Move it into an inner element's padding instead, so only the height animates.",
    "animate changes padding on <motion.div>, which runs layout on every frame. Move it into an inner element's padding instead, so only the height animates.",
    "animate changes marginLeft on <motion.div>, which runs layout on every frame. Animate x instead.",
  ]);
});

test("reports will-change on a property that never composites", () => {
  expect(
    messages(
      page(
        'export const Shine = () => <div className="will-change-[background-position] animate-shine" />;\nexport const Both = () => <div className="hover:will-change-[transform,width]" />;\nexport const All = () => <div className="will-change-[all]" />;\nexport const Styled = () => <div style={{ willChange: "transform, top" }} />;\n',
      ),
    ),
  ).toStrictEqual([
    "will-change-[background-position] names background-position, which never animates on the compositor, so the hint cannot help. Name transform, opacity or filter instead, or remove it.",
    "hover:will-change-[transform,width] names width, which never animates on the compositor, so the hint cannot help. Write hover:will-change-[transform].",
    "will-change-[all] names all, which will-change does not accept, so the browser drops the whole declaration. Name the property that animates, as in will-change-[transform].",
    'willChange: "transform, top" names top, which never animates on the compositor, so the hint cannot help. Write willChange: "transform".',
  ]);
});

test("leaves measured heights and sizes set from a measured variable", () => {
  expect(
    messages(
      page(
        'export const A = () => <Accordion.Panel className="h-(--accordion-panel-height) transition-[height] data-starting-style:h-0" />;\nexport const B = () => <NavigationMenu.Positioner className="h-(--positioner-height) w-(--positioner-width) transition-[top,left,right,bottom] duration-[0.35s] data-instant:left-0" />;\nexport const C = () => <NavigationMenu.Popup className="h-(--popup-height) w-(--popup-width) transition-[opacity,scale,width,height] data-starting-style:w-(--popup-width)" />;\nexport const D = () => <header className="h-(--header-height) transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12" />;\nexport const E = () => <div className="grid grid-rows-[0fr] transition-[grid-template-rows] data-open:grid-rows-[1fr]" />;\nexport const F = () => <div style={{ willChange: "transform, opacity" }} />;\n',
      ),
    ),
  ).toStrictEqual([]);
});

test("leaves sizes that only a setting or a keyword changes", () => {
  expect(
    messages(
      page(
        'export const A = () => <div className="w-full transition-[width] md:w-60 dark:w-72 first:w-10" />;\nexport const B = ({ open }) => <div className={cn("transition-[width]", open ? "w-auto" : "w-0")} />;\nexport const C = () => <div className="mx-auto transition-[margin] hover:mx-2" />;\nexport const D = () => <div className="transition-[width] w-60" style={{ width: 240 }} />;\nexport const E = ({ open }) => <div className={cn("w-60", open && "transition-[width]")} />;\nexport const F = () => <div className="transition-[all] hover:w-60" />;\n',
      ),
    ),
  ).toStrictEqual([]);
});

test("leaves sizes that a custom breakpoint or a style variant changes", () => {
  expect(
    messages(
      page(
        'export const A = () => <div className="w-full transition-[width] sidebar-left:w-64" />;\nexport const B = () => <div className="px-2 transition-[padding] style-nova:px-4" />;\nexport const C = () => <div className="left-0 transition-[left] group-first:left-4 not-first:left-2" />;\n',
      ),
    ),
  ).toStrictEqual([]);
});

test("leaves variants that cva picks once per element", () => {
  expect(
    messages(
      'import { cva } from "class-variance-authority";\n\nexport const list = cva("flex transition-[gap,opacity]", {\n  variants: { variant: { compact: "gap-0", loose: "gap-4" } },\n});\n',
    ),
  ).toStrictEqual([]);
});

test("reports a style object shared by two elements once", () => {
  expect(
    messages(
      page(
        'const LAYER = { willChange: "width" };\n\nexport const A = () => <div style={LAYER} />;\nexport const B = () => <span style={LAYER} />;\n',
      ),
    ),
  ).toStrictEqual([
    'willChange: "width" names width, which never animates on the compositor, so the hint cannot help. Name transform, opacity or filter instead, or remove it.',
  ]);
});

test("leaves Motion values it cannot read and keys that do not run layout", () => {
  expect(
    messages(
      page(
        'export const A = ({ step, bounds }) => <motion.div animate={{ height: step === "default" ? 388 : bounds.height }} />;\nexport const B = ({ bounds }) => <motion.div animate={{ width: bounds.width }} />;\nexport const C = () => <motion.div initial={{ width: 0 }} animate={{ x: 0, opacity: 1 }} />;\nexport const D = () => <motion.rect animate={{ width: 40 }} />;\nexport const E = ({ width }) => <motion.div animate={{ width }} />;\nexport const F = () => <div animate={{ width: 40 }} />;\n',
      ),
    ),
  ).toStrictEqual([]);
});

test("leaves Motion values that never change and sizes measured by a library", () => {
  expect(
    messages(
      page(
        'const variants = { open: { width: 240, opacity: 1 }, closed: { width: 240, opacity: 0 } };\n\nexport const A = ({ open }) => <motion.div initial={false} animate={{ width: "100%", opacity: open ? 1 : 0 }} />;\nexport const B = ({ open }) => <motion.div initial={false} variants={variants} animate={open ? "open" : "closed"} />;\nexport const C = ({ open }) => <motion.div animate={{ width: open ? "var(--radix-popover-trigger-width)" : 0 }} />;\n',
      ),
    ),
  ).toStrictEqual([]);
});

test("measured adds variable prefixes that hold a measured size", () => {
  const code = page(
    'export const Panel = () => <div className="w-(--panel-width) transition-[width] data-open:w-(--panel-width)" />;\n',
  );

  expect(messages(code)).toHaveLength(1);
  expect(messages(code, { measured: ["--panel-"] })).toStrictEqual([]);
});

test("functions names the class helpers it reads", () => {
  const code =
    'import { tw } from "@/lib/tw";\n\nexport const panel = tw("w-60 transition-[width] data-closed:w-0");\n';

  expect(messages(code)).toStrictEqual([]);
  expect(messages(code, { functions: ["tw"] })).toStrictEqual([
    "transition-[width] animates width, which runs layout on every frame. Animate scale or clip-path instead, or give the element Motion's layout prop.",
  ]);
});

test("follows a function variant by its decoded name and ignores shadowed motion", () => {
  expect(
    messages(
      page(
        [
          'const variants = { "a&b": () => ({ left: 24 }) };',
          'export const A = () => <motion.div variants={variants} animate="a&amp;b" />;',
          "export const B = ({ motion }) => <motion.div animate={{ width: 42 }} />;",
        ].join("\n"),
      ),
    ),
  ).toStrictEqual([
    "animate changes left on <motion.div>, which runs layout on every frame. Animate x instead.",
  ]);
});

const panel = (value: string) =>
  page(
    `export const Panel = ({active}: {active: boolean}) => <div className={cn("transition-[width,opacity]", {"w-12": ${value}, "opacity-50": active})} />;`,
  );

test("only treats conditional object keys as changing layout", () => {
  expect(messages(panel("false"))).toStrictEqual([]);
  expect(messages(panel("true"))).toStrictEqual([]);
  expect(messages(panel("active"))).toHaveLength(1);
});
