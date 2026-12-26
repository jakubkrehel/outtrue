import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-squashed-icons";

const page = (body: string, imports = "") =>
  `${imports}export default function Fixture(props: { children?: React.ReactNode; title: string; count?: number; items: string[]; open: boolean }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

const shrinks = (name: string, size: string) =>
  `${name} shrinks below ${size} when the text beside it runs long, because flex items shrink by default. Add shrink-0.`;

const lucide =
  'import { Check, ChevronRight, Globe, X } from "lucide-react";\n';

test("reports an icon, dot, svg or icon button beside text that can grow", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="flex items-center gap-2"><ChevronRight className="size-4" /><span>{props.title}</span></div>',
        '<div className="flex items-center gap-3"><span className="size-2 rounded-full bg-green-500" /><p>{props.title}</p></div>',
        '<div className="flex items-center gap-2"><svg className="size-4" viewBox="0 0 16 16" /><span className="truncate">{props.title}</span></div>',
        '<button type="button" className="inline-flex items-center gap-2"><IconCircleCheck className="size-4" />{props.children}</button>',
        '<div className="flex items-start gap-2"><button type="button" className="flex size-8 items-center justify-center rounded-md" aria-label="Dismiss"><X className="size-4" /></button><p>{props.title}</p></div>',
        '<label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4" />Email me when someone replies</label>',
      ].join("\n      "),
      `${lucide}import IconCircleCheck from "central-icons/IconCircleCheck";\n`,
    ),
  });

  expect(result[path]).toStrictEqual([
    shrinks("<ChevronRight>", "size-4"),
    "<span> with size-2 rounded-full squeezes into an oval when the text beside it runs long, because flex items shrink by default. Add shrink-0.",
    shrinks("<svg>", "size-4"),
    shrinks("<IconCircleCheck>", "size-4"),
    shrinks("<button>", "size-8"),
    shrinks('<input type="checkbox">', "h-4 w-4"),
  ]);
});

test("reads a count beside long text and a component placed in the flow", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="flex gap-2"><Check className="size-4" /><span>{props.items.length} people have already replied to this</span></div>',
        '<div className="flex gap-2"><Check className="size-4" /><Badge className="relative top-px">{props.title}</Badge></div>',
      ].join("\n      "),
      lucide,
    ),
  });

  expect(result[path]).toStrictEqual([
    shrinks("<Check>", "size-4"),
    shrinks("<Check>", "size-4"),
  ]);
});

test("reads icons in a condition, a ternary and a motion row", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<motion.div className="flex gap-2">{props.open && <Check />}<span>{props.title}</span></motion.div>',
        '<div className="flex gap-2">{props.open ? <Check className="size-4" /> : <X className="size-4" />}{props.title}</div>',
      ].join("\n      "),
      lucide,
    ),
  });

  expect(result[path]).toStrictEqual([
    shrinks("<Check>", "its size"),
    shrinks("<Check>", "size-4"),
    shrinks("<X>", "size-4"),
  ]);
});

test("leaves an item that keeps its size and text that cannot push", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="flex items-center gap-2"><ChevronRight className="size-4 shrink-0" /><span>{props.title}</span></div>',
        '<div className="flex items-center gap-2"><Check className="size-4" /><span className="min-w-0 flex-1 truncate">{props.title}</span></div>',
        '<div className="flex items-center gap-2"><img className="size-8 rounded-full" src="/a.png" alt="" /><span className="truncate">{props.title}</span></div>',
        '<div className="flex items-center gap-2"><Check className="size-4" /><span>Saved</span></div>',
        '<span className="flex w-20 justify-center"><span className="flex size-6 items-center justify-center rounded-full"><Globe className="size-4" /></span><span className="sr-only">{props.title}</span></span>',
        '<div className="flex items-center gap-1"><Globe className="size-3.5 shrink-0" />{props.count === undefined ? <div className="h-5 w-12 animate-pulse rounded-md" /> : <span>{props.count} links</span>}</div>',
        '<div className="flex items-center gap-2 [&_svg]:shrink-0"><Check className="size-4" />{props.title}</div>',
        '<div className="flex flex-col items-center gap-2"><Check className="size-4" /><p>{props.title}</p></div>',
        '<div className="flex flex-wrap gap-2"><Check className="size-4" /><p>{props.title}</p></div>',
        '<div className="flex gap-2"><Avatar className="size-8" /><p>{props.title}</p></div>',
        '<div className="flex gap-2"><span className="flex size-6 items-center justify-center rounded-full">{props.count}</span><p>{props.title}</p></div>',
        '<div className="flex gap-2"><Check className={props.title} /><p>{props.title}</p></div>',
        '<div className="flex gap-2"><Check className="size-4" /><p className={cn("text-sm", props.title)}>{props.title}</p></div>',
        '<div className="flex gap-2"><Check className="size-4" /><p className="w-24">{props.title}</p></div>',
        '<div className="flex gap-2"><Check className="size-4 md:shrink-0" /><p>{props.title}</p></div>',
        '<div className="flex gap-2 *:shrink-0"><Check className="size-4" /><p>{props.title}</p></div>',
        '<div className="absolute flex gap-2"><Check className="size-4" /><p>{props.title}</p></div>',
        '<div className="flex gap-2"><Check className="size-4" style={{ flexShrink: 0 }} /><p>{props.title}</p></div>',
        '<div className="flex gap-2"><Check className="absolute size-4" /><p>{props.title}</p></div>',
        '<Row className="flex gap-2"><Check className="size-4" /><p>{props.title}</p></Row>',
        '<div className="flex gap-2"><svg viewBox="0 0 16 16" /><p>{props.title}</p></div>',
        '<div className="flex gap-2">{props.open ? <Check className="size-4" /> : <span>{props.title}</span>}</div>',
        '<div className="flex gap-2"><Check className="size-4" />{props.open ? "Hide details" : "Show details"}</div>',
        '<div className="flex gap-2"><Check className="size-4" /><span>{props.items.length} members</span></div>',
        '<div className="flex gap-1"><button type="button" className="flex size-7 items-center justify-center" aria-label="Next"><X className="size-4" /></button><span>{(props.count ?? 0) + 1} of {props.items?.length}</span></div>',
        '<div className="ml-auto flex gap-2">{props.open ? withTooltip(<Check className="size-3.5" />, "Supports tool use") : null}<X className="size-3" /></div>',
        '<div className="relative flex justify-center"><Badge className="top-1/2 -left-16 -translate-y-1/2">{props.title}</Badge><button type="button" className="flex size-24 rounded-full" aria-label="Play" /></div>',
      ].join("\n      "),
      lucide,
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves a row that keeps the width of its content or hands the long text to a flex-1 item", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="flex w-full items-center"><span className="flex-1 truncate">{props.title}</span><span className="shrink-0">{props.children}</span><ChevronRight className="size-4" /></div>',
        '<div className="flex w-max items-center gap-2"><Check className="size-4" /><span>{props.title}</span></div>',
        '<div className="flex min-w-max gap-2"><Check className="size-4" /><span>{props.title}</span></div>',
        '<div className="flex w-fit gap-2 whitespace-nowrap"><Check className="size-4" />{props.title}</div>',
        '<button type="button" className="inline-flex items-center gap-2 whitespace-nowrap"><Check className="size-4" />{props.title}</button>',
        '<div className="flex"><span className="flex items-center gap-2 whitespace-nowrap"><span className="size-3.5 rounded" />gray/{props.title}</span></div>',
        '<Button asChild><a href="/" className="flex items-center gap-2"><Check className="size-4" />{props.title}</a></Button>',
        '<div className="flex gap-2"><IconContext.Provider value={{}}><Check /></IconContext.Provider><span>{props.title}</span></div>',
        '<div className="flex gap-2"><Check className="size-4 shrink" /><p>{props.title}</p></div>',
      ].join("\n      "),
      `${lucide}import { IconContext } from "react-icons";\n`,
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("reports a row that its parent stretches or lets shrink below its content", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div className="flex items-center gap-2"><Check className="size-4" /><span>{props.title}</span><div className="flex-1" /></div>',
        '<div className="flex gap-2 whitespace-nowrap"><Check className="size-4" /><span>{props.title}</span></div>',
        '<div className="flex flex-col"><span className="inline-flex gap-2 whitespace-nowrap"><Check className="size-4" />{props.title}</span></div>',
        '<div className="flex"><span className="flex min-w-0 gap-2 whitespace-nowrap"><Check className="size-4" />{props.title}</span></div>',
        '<div className="flex"><div className="flex w-max gap-2"><Check className="size-4" /><span>{props.title}</span></div></div>',
        '<div className="flex w-max max-w-full gap-2"><Check className="size-4" /><span>{props.title}</span></div>',
      ].join("\n      "),
      lucide,
    ),
  });

  expect(result[path]).toStrictEqual(
    Array.from({ length: 6 }, () => shrinks("<Check>", "size-4")),
  );
});

test("reads icon sources from the option", () => {
  const code = page(
    '<div className="flex gap-2"><LanguageIcon /><span className="truncate">{props.title}</span></div>',
    'import LanguageIcon from "@/icons/language-icon";\n',
  );

  expect(lint(rule, { [path]: code })[path]).toHaveLength(0);
  expect(
    lint(rule, { [path]: code }, { icons: ["@/icons"] })[path],
  ).toStrictEqual([shrinks("<LanguageIcon>", "its size")]);
  expect(
    lint(rule, { [path]: code }, { icons: ["src/icons"] })[path],
  ).toStrictEqual([shrinks("<LanguageIcon>", "its size")]);
});

test("leaves icons that a stylesheet keeps from shrinking", () => {
  const code = page(
    '<div className="flex gap-2"><Check className="size-4" /><span className="size-2 rounded-full" /><p>{props.title}</p></div>',
    lucide,
  );

  expect(
    lint(rule, {
      "src/app/globals.css":
        "@layer base {\n  svg {\n    flex-shrink: 0;\n  }\n}\n",
      [path]: code,
    })[path],
  ).toStrictEqual([
    "<span> with size-2 rounded-full squeezes into an oval when the text beside it runs long, because flex items shrink by default. Add shrink-0.",
  ]);
  expect(
    lint(
      rule,
      { "styles/base.css": "svg { @apply shrink-0; }\n", [path]: code },
      { theme: ["styles/base.css"] },
    )[path],
  ).toHaveLength(1);
});

test("adds shrink-0 to the item", () => {
  const code = page(
    [
      '<div className="flex gap-2"><ChevronRight className="size-4" /><span>{props.title}</span></div>',
      '<div className="flex gap-2"><Check />{props.title}</div>',
      '<div className="flex gap-2"><X className={cn("size-4", props.open && "rotate-45")} />{props.title}</div>',
      '<div className="flex gap-2"><X className={props.open ? "size-4" : "size-5"} />{props.title}</div>',
    ].join("\n      "),
    lucide,
  );

  expect(fixed(rule, code)).toBe(
    page(
      [
        '<div className="flex gap-2"><ChevronRight className="size-4 shrink-0" /><span>{props.title}</span></div>',
        '<div className="flex gap-2"><Check className="shrink-0" />{props.title}</div>',
        '<div className="flex gap-2"><X className={cn("size-4 shrink-0", props.open && "rotate-45")} />{props.title}</div>',
        '<div className="flex gap-2"><X className={props.open ? "size-4" : "size-5"} />{props.title}</div>',
      ].join("\n      "),
      lucide,
    ),
  );
});

test("leaves icons beside formatted counters and unknown function results", () => {
  const code = page(
    [
      '<div className="flex"><Check className="size-4" />{count.toLocaleString("en-US")} words</div>',
      '<div className="flex"><Check className="size-4" /><span>{timeLabel(progress, minutes)}</span></div>',
      '<div className="flex"><Check className="size-4" />{format?.(value)}</div>',
    ].join("\n"),
    lucide,
  );
  expect(lint(rule, { [path]: code })[path]).toStrictEqual([]);
  expect(fixed(rule, code)).toBe(code);
});

test("counts cooked template text at the same threshold as a string", () => {
  const code = page(
    [
      '<div className="flex"><svg className="size-4"/><span>{`0123456789abcdef`}</span></div>',
      '<div className="flex"><svg className="size-5"/><span>{`0123456789abcd\\u0065`}</span></div>',
    ].join("\n"),
  );
  expect(fixed(rule, code)).toBe(code.replace("size-4", "size-4 shrink-0"));
});

test("leaves components shadowing imported icons alone", () => {
  const code = `${lucide}import * as Icons from "lucide-react";
    function Bar({ Check, Icons, title }) {
      return <div className="flex"><Check /><Icons.Check />{title}</div>;
    }`;
  expect(lint(rule, { [path]: code })[path]).toStrictEqual([]);
});
