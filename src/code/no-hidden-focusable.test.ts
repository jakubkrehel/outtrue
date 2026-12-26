import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-hidden-focusable";

const page = (body: string, head = "") =>
  `${head}export default function Fixture(props: { index: number; items: string[]; open?: boolean }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

const hides = (holder: string, focusable: string, inert = "inert") =>
  `aria-hidden on this ${holder} hides the ${focusable} inside it from screen readers, but Tab still reaches it, so a keyboard user lands on a control that announces nothing. Add ${inert} to the ${holder}, or remove aria-hidden.`;

test("reports a control that Tab reaches inside an aria-hidden element", () => {
  const result = lint(rule, {
    [path]: page(
      [
        "<div aria-hidden><Switch /></div>",
        '<div aria-hidden="true"><a href="/">Home</a></div>',
        "<div aria-hidden={true}><p><button>Save</button><input /></p></div>",
        '<ul aria-hidden>{props.items.map((item) => <li key={item}><input type="checkbox" /></li>)}</ul>',
        "<div aria-hidden>{props.open && <select />}</div>",
        "<motion.div aria-hidden><textarea /></motion.div>",
        "<span aria-hidden><span tabIndex={0} /></span>",
        "<div aria-hidden><div contentEditable /></div>",
        "<div aria-hidden><details><summary>More</summary></details></div>",
        '<div aria-hidden><iframe title="Map" /></div>',
        "<div aria-hidden><video controls /></div>",
      ].join("\n      "),
      'import { motion } from "motion/react";\n\nimport { Switch } from "@/components/ui/switch";\n\n',
    ),
  });

  expect(result[path]).toStrictEqual([
    hides("<div>", "<Switch>"),
    hides("<div>", "<a>"),
    hides("<div>", "<button>"),
    hides("<ul>", "<input>"),
    hides("<div>", "<select>"),
    hides("<motion.div>", "<textarea>"),
    hides("<span>", "<span>"),
    hides("<div>", "<div>"),
    hides("<div>", "<summary>"),
    hides("<div>", "<iframe>"),
    hides("<div>", "<video>"),
  ]);
});

test("leaves aria-hidden that keeps focus out or holds nothing Tab reaches", () => {
  const result = lint(rule, {
    [path]: page(
      [
        "<div aria-hidden inert><button>Save</button></div>",
        '<div aria-hidden inert=""><button>Share</button></div>',
        "<div inert><div aria-hidden><button>Undo</button></div></div>",
        "<div aria-hidden={props.open}><button>Redo</button></div>",
        '<div aria-hidden="false"><button>Copy</button></div>',
        "<div aria-hidden {...props}><button>Cut</button></div>",
        "<div aria-hidden><button disabled>Paste</button><button tabIndex={-1}>Find</button><button aria-hidden tabIndex={-1}>Stop</button><button {...props}>Go</button></div>",
        '<div aria-hidden><div tabIndex={props.index} /><input type="hidden" /><a>Home</a><video /><Card /></div>',
        "<div hidden><div aria-hidden><button>Open</button></div></div>",
        '<div className="hidden md:block"><div aria-hidden><button>Close</button></div></div>',
        '<div aria-hidden className="invisible"><button>Next</button></div>',
        '<div aria-hidden style={{ display: "none" }}><button>Back</button></div>',
        "<div aria-hidden><Dialog.Portal><button>Menu</button></Dialog.Portal><PopoverContent><button>More</button></PopoverContent></div>",
        "<div aria-hidden><Tooltip content={<button>Help</button>} /></div>",
        "<div aria-hidden>{createPortal(<button>Share</button>, document.body)}</div>",
        "<Icon aria-hidden><button>Like</button></Icon>",
        "<div aria-hidden><button>Print</button></div>",
      ].join("\n      "),
      'import { createPortal } from "react-dom";\n\nimport { Card } from "@/components/card";\nimport { Dialog } from "@/components/dialog";\nimport { Icon } from "@/components/icon";\nimport { PopoverContent } from "@/components/popover";\nimport { Tooltip } from "@/components/tooltip";\n\n',
    ),
  });

  expect(result[path]).toStrictEqual([hides("<div>", "<button>")]);
});

test("reads the components in focusables", () => {
  const result = lint(
    rule,
    {
      [path]: page(
        "<div aria-hidden><IconButton /></div>\n      <div aria-hidden><Switch /></div>",
        'import { IconButton } from "@/components/icon-button";\nimport { Switch } from "@/components/ui/switch";\n\n',
      ),
    },
    { focusables: ["IconButton"] },
  );

  expect(result[path]).toStrictEqual([hides("<div>", "<IconButton>")]);
});

test("leaves a control that is not rendered or that a disabled fieldset turns off", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div aria-hidden><button className="hidden">Save</button><button hidden>Undo</button></div>',
        '<div aria-hidden><input type="file" style={{ display: "none" }} /><Input type="hidden" name="token" /></div>',
        "<div aria-hidden><fieldset disabled><button>Redo</button><select /></fieldset></div>",
        "<fieldset disabled><div aria-hidden><input /></div></fieldset>",
        "<div aria-hidden><dialog><button>Close</button></dialog></div>",
        '<div aria-hidden><fieldset disabled><a href="/">Home</a></fieldset></div>',
      ].join("\n      "),
      'import { Input } from "@/components/ui/input";\n\n',
    ),
  });

  expect(result[path]).toStrictEqual([hides("<div>", "<a>")]);
});

test("writes inert as a string before React 19", () => {
  const body = page("<div aria-hidden><button>Save</button></div>");
  const result = lint(rule, {
    "apps/legacy/package.json": JSON.stringify({
      dependencies: { react: "^18.3.1" },
    }),
    "apps/legacy/src/page.tsx": body,
    "apps/next/package.json": JSON.stringify({
      dependencies: { react: "^19.1.0" },
    }),
    "apps/next/src/page.tsx": body,
  });

  expect(result["apps/legacy/src/page.tsx"]).toStrictEqual([
    hides("<div>", "<button>", 'inert=""'),
  ]);
  expect(result["apps/next/src/page.tsx"]).toStrictEqual([
    hides("<div>", "<button>"),
  ]);
});

test("requires evidence the control can actually receive focus", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<div aria-hidden><input type="hidden" tabIndex={0} /></div>',
        "<div aria-hidden><a href={undefined}>No link</a></div>",
        "<div aria-hidden><a href={null}>No link</a></div>",
        '<div aria-hidden><button className={props.open ? "hidden" : "invisible"}>Save</button></div>',
        "<div aria-hidden><video controls={false} /></div>",
        "<div aria-hidden><div contentEditable={null} /></div>",
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([]);
});

test("a child cannot undo aria-hidden on its ancestor", () => {
  const result = lint(rule, {
    [path]: page(
      '<div aria-hidden><button aria-hidden={false}>Save</button></div><section aria-hidden><a href="/" aria-hidden="true">Home</a></section><button aria-hidden={false}>Buy</button>',
    ),
  });
  expect(result[path]).toStrictEqual([
    hides("<div>", "<button>"),
    hides("<section>", "<a>"),
  ]);
});

test("nullish media controls do not make media focusable", () => {
  const result = lint(rule, {
    [path]: page(
      "<div aria-hidden><video controls={null} /><audio controls={undefined} /></div>",
    ),
  });
  expect(result[path]).toStrictEqual([]);
});
