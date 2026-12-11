import { expect, test } from "vitest";

import { both, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-redundant-aria-label";

const page = (body: string) =>
  `export default function Fixture(props: { label: string; compact: boolean }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const says = (label: string, element: string) =>
  `aria-label="${label}" repeats the text ${element} already shows, so it can only drift out of sync with that text, and translation tools handle it inconsistently. Remove aria-label.`;

test("reports a label that repeats the text of a button, link, heading or toggle", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button aria-label="Continue" type="button">Continue</button>',
        '<a aria-label="Sign up" href="/signup">Sign Up</a>',
        '<h2 aria-label="Pricing">Pricing</h2>',
        '<div aria-label="Billing" role="tab">Billing</div>',
        '<ToggleGroupItem aria-label="This Week" value="week">\n        This Week\n      </ToggleGroupItem>',
        '<Tabs.Trigger aria-label={"Account"} value="account">Account</Tabs.Trigger>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    says("Continue", "this <button>"),
    says("Sign up", "this <a>"),
    says("Pricing", "this <h2>"),
    says("Billing", "this <div>"),
    says("This Week", "this <ToggleGroupItem>"),
    says("Account", "this <Tabs.Trigger>"),
  ]);
});

test("reads text inside spans and skips icons hidden with aria-hidden", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<m.button aria-label="Buy" type="button">',
        '  <span className="font-semibold">Buy</span>',
        '  <IconPlusSmall aria-hidden="true" className="size-7" />',
        "</m.button>",
        '<button aria-label="Delete" type="button">',
        "  <TrashIcon aria-hidden />",
        "  Delete",
        "</button>",
        '<button aria-label="Save draft" type="button">',
        '  Save{" "}',
        "  <strong>draft</strong>",
        "  {/* the label */}",
        "</button>",
        '<button aria-label="Next" type="button">',
        "  <>Next</>",
        '  <svg aria-hidden={true} viewBox="0 0 16 16"><title>Arrow</title></svg>',
        "</button>",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    says("Buy", "this <m.button>"),
    says("Delete", "this <button>"),
    says("Save draft", "this <button>"),
    says("Next", "this <button>"),
  ]);
});

test("reads entities and spaces the same way in both linters", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button aria-label="Don&apos;t save" type="button">Don&apos;t save</button>',
        '<button aria-label="Rock &amp; roll" type="button">Rock &amp; roll</button>',
        '<button aria-label="This Week" type="button">This&nbsp;Week</button>',
        '<button aria-label="Save" type="button">Save&hellip;</button>',
        '<button aria-label="Don\'t save" type="button">Don’t save</button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    says("Don't save", "this <button>"),
    says("Rock & roll", "this <button>"),
    says("This Week", "this <button>"),
  ]);
});

test("leaves a label that names more, less or something else than the text", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button aria-label="Save card" type="button">Save</button>',
        '<button aria-label="Close dialog" type="button">Dismiss</button>',
        '<button aria-label="Next" type="button">Next →</button>',
        '<button aria-label="Ok" type="button">OK</button>',
        '<a aria-label="Tailwind css" href="/">Tailwind CSS</a>',
        '<button aria-label="×" type="button">×</button>',
        '<ToggleGroupItem aria-label="B" value="bold">B</ToggleGroupItem>',
        '<button aria-label="1" type="button">1</button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves text it cannot read in full", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button aria-label="Save" type="button">{props.label}</button>',
        '<button aria-label="Save" type="button">{props.compact ? "Save" : "Save changes"}</button>',
        '<ToggleGroupItem aria-label="Newest" value="newest"><ArrowDownIcon />Newest</ToggleGroupItem>',
        '<button aria-label="Save" type="button">Save<Badge aria-hidden={props.compact}>New</Badge></button>',
        '<button aria-label="Save" type="button"><span {...props}>Save</span></button>',
        '<button aria-label="Save" type="button"><img alt="" src="/disk.png" />Save</button>',
        '<button aria-label="Save" type="button"><svg viewBox="0 0 16 16"><title>Disk</title></svg>Save</button>',
        '<button aria-label="Save" type="button"><span title="Save">Save</span></button>',
        '<button aria-label="Save" type="button"><span aria-label="Disk">💾</span>Save</button>',
        '<button aria-label={props.label} type="button">Save</button>',
        '<button aria-label={`Save`} type="button">Save</button>',
        '<button aria-label={"Save" as const} type="button">Save</button>',
        '<button aria-label="Save" type="button">{"Save" satisfies string}</button>',
        '<button aria-label={"Don&apos;t save"} type="button">Don&apos;t save</button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves text that is hidden or only shown on some screens", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button aria-label="Menu" type="button"><span className="sr-only">Menu</span><MenuIcon aria-hidden="true" /></button>',
        '<button aria-label="Save" type="button"><span className="hidden sm:inline">Save</span><SaveIcon aria-hidden="true" /></button>',
        '<button aria-label="Save" type="button"><span className={props.label}>Save</span></button>',
        '<button aria-label="Save" type="button"><span className="opacity-0 group-hover:opacity-100">Save</span></button>',
        '<button aria-label="Save" type="button"><span style={{ display: "none" }}>Save</span></button>',
        '<button aria-label="Save" type="button"><span hidden>Save</span></button>',
        '<button aria-label="Close" type="button"><span aria-hidden="true">Close</span></button>',
        '<button aria-label="Settings" className="max-md:[&>span]:hidden" type="button"><SettingsIcon aria-hidden="true" /><span>Settings</span></button>',
        '<button aria-label="Settings" className="*:hidden md:*:inline" type="button"><span>Settings</span></button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves text whose case CSS changes", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<a aria-label="Contact us" className="text-xs uppercase" href="/contact">Contact us</a>',
        '<button aria-label="Save" type="button"><span className="font-semibold uppercase">Save</span></button>',
        '<button aria-label="OK" className="lowercase" type="button">OK</button>',
        '<button aria-label="Save" style={{ textTransform: "uppercase" }} type="button">Save</button>',
        '<button aria-label="Save" type="button"><span style={{ textTransform: "uppercase" }}>Save</span></button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves an element whose classes or props it cannot read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<a aria-label="Docs" className={props.label} href="/docs">Docs</a>',
        '<button aria-label="Save" className={buttonVariants({ variant: "link" })} type="button">Save</button>',
        '<button {...props} aria-label="Save">Save</button>',
        '<button aria-label="Save" classList={{ "after:content-[\'→\']": props.compact }} type="button">Save</button>',
        '<button aria-label="Save" className="hidden sm:flex [&_svg]:size-4" type="button">Save</button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    says("Save", "this <button>"),
  ]);
});

test("leaves text that before: or after: content adds to", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<a aria-label="Docs" className="after:content-[\'_↗\']" href="/docs">Docs</a>',
        '<button aria-label="Section" type="button"><span className="before:content-[\'#\']">Section</span></button>',
        '<button aria-label="Save" className="relative after:absolute after:-inset-2" type="button">Save</button>',
        '<button aria-label="Share" className="after:content-[\'\']" type="button">Share</button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    says("Save", "this <button>"),
    says("Share", "this <button>"),
  ]);
});

test("leaves words that JSX or CSS may run together", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button aria-label="Buy now" type="button">',
        "  Buy",
        "  <span>now</span>",
        "</button>",
        '<button aria-label="Step 1" type="button">',
        "  Step",
        '  {"1"}',
        "</button>",
        '<button aria-label="Buy now" type="button"><span>Buy</span><span>now</span></button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves elements whose name does not come from their text", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<svg aria-label="Next.js" role="img" viewBox="0 0 24 24"><title>Next.js</title><path d="M0 0h24v24H0z" /></svg>',
        '<nav aria-label="Primary">Primary</nav>',
        '<section aria-label="Pricing">Pricing</section>',
        '<span aria-label="Beta">Beta</span>',
        '<div aria-label="Filters" role="group">Filters</div>',
        '<button aria-label="Theme" role="combobox" type="button">Theme</button>',
        '<div aria-label="Save" role={props.label}>Save</div>',
        '<button aria-label="Save" aria-labelledby="save-label" type="button">Save</button>',
        '<Switch aria-label="Dark mode">Dark mode</Switch>',
        '<Tooltip aria-label="Copy">Copy</Tooltip>',
        '<BubbleReactions aria-label="Reactions">Reactions</BubbleReactions>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("checks the components the option names", () => {
  const code = page(
    [
      '<Chip aria-label="Beta">Beta</Chip>',
      '<Button aria-label="Save">Save</Button>',
    ].join("\n      "),
  );

  expect(
    lint(rule, { "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toStrictEqual([says("Save", "this <Button>")]);
  expect(
    lint(rule, { "src/app/page.tsx": code }, { components: "^Chip$" })[
      "src/app/page.tsx"
    ],
  ).toStrictEqual([says("Beta", "this <Chip>")]);
});

test("reads classes through the functions option", () => {
  const code = page(
    '<button aria-label="Save" type="button"><span className={tw("font-semibold")}>Save</span></button>',
  );

  expect(
    lint(rule, { "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toHaveLength(0);
  expect(
    lint(rule, { "src/app/page.tsx": code }, { functions: ["tw"] })[
      "src/app/page.tsx"
    ],
  ).toStrictEqual([says("Save", "this <button>")]);
});

test("never reports the element label-in-name reports", () => {
  const reported = both(
    {
      files: {
        "src/app/page.tsx": page(
          [
            '<button aria-label="Close dialog" type="button">Dismiss</button>',
            '<button aria-label="Close" type="button">Close</button>',
            '<button aria-label="close" type="button">Close</button>',
            '<a aria-label="Read the docs" href="/docs">Docs</a>',
            '<a aria-label="Docs" href="/docs">Docs</a>',
          ].join("\n      "),
        ),
      },
      rules: {
        "outtrue/label-in-name": undefined,
        "outtrue/no-redundant-aria-label": undefined,
      },
    },
    (_directory, diagnostics) =>
      diagnostics.map(({ code, line }) => `${line} ${code}`),
  );

  expect(reported).toStrictEqual([
    "4 outtrue(label-in-name)",
    "5 outtrue(no-redundant-aria-label)",
    "6 outtrue(no-redundant-aria-label)",
    "8 outtrue(no-redundant-aria-label)",
  ]);
});
