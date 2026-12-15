import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "vitest";

import { eslint } from "../rules/rule.test-utils.ts";

const SVELTE = "src/Page.svelte";
const VUE = "src/Page.vue";
const ASTRO = "src/Page.astro";

const rules = { "no-important": undefined, "no-raw-values": undefined };

function findings(files: Record<string, string>) {
  return eslint({ files, rules }, (_, diagnostics) =>
    diagnostics.map(
      ({ filename, line, column, message }) =>
        `${filename} ${line}:${column} ${message.split(" ")[0]}`,
    ),
  );
}

test("reads plain classes in all three templates at their source locations", () => {
  const markup = '<div class="p-[16px] font-bold!"></div>';
  expect(
    findings({
      [ASTRO]: markup,
      [SVELTE]: markup,
      [VUE]: `<template>\n${markup}\n</template>`,
    }),
  ).toStrictEqual([
    "src/Page.astro 1:12 font-bold!",
    "src/Page.astro 1:12 p-[16px]",
    "src/Page.svelte 1:13 font-bold!",
    "src/Page.svelte 1:13 p-[16px]",
    "src/Page.vue 2:12 font-bold!",
    "src/Page.vue 2:12 p-[16px]",
  ]);
});

test("reads complete class tokens in expressions, directives and mixed values only once", () => {
  const expression = `[active && 'p-[12px]', {'m-[8px]': ok, 'h-[9px]': false}, cn('block!')]`;
  const result = findings({
    [SVELTE]: [
      `<div class={${expression}}></div>`,
      "<div class:w-[4px]={ok} class:h-[3px]={false}></div>",
      "<div class=\"p-[2px] w-{n} {ok ? 'h-[5px]' : 'h-2'} m-[7px]{suffix}\"></div>",
      "<div class=\"prefix-{cn('p-[4px]')}\"></div>",
    ].join("\n"),
    [VUE]: `<template><div class="block" :class="${expression}" /><div v-bind:class="ok ? 'p-[4px]' : 'p-0'" /></template>`,
    [ASTRO]: `<div class:list={${expression}}></div>`,
  });
  expect(result.map((item) => item.split(" ").at(-1))).toStrictEqual([
    "p-[12px]",
    "m-[8px]",
    "block!",
    "p-[12px]",
    "m-[8px]",
    "block!",
    "w-[4px]",
    "p-[2px]",
    "h-[5px]",
    "p-[12px]",
    "m-[8px]",
    "block!",
    "p-[4px]",
  ]);
});

test("follows script constants without mistaking loop variables for them", () => {
  const script =
    'const item = "p-[7px]"; const base = "m-[8px]"; const items = ["p-4"];';
  const diagnostics = findings({
    [SVELTE]: [
      `<script lang="ts">${script}</script>`,
      "{#each items as item}<div class={cn(item, base)}></div>{/each}",
      "<div class={base}></div>",
    ].join("\n"),
    [VUE]: [
      `<script setup lang="ts">${script}</script>`,
      '<template><div v-for="item of items" :class="[item, base]" /></template>',
    ].join("\n"),
    [ASTRO]: `---\n${script}\n---\n<div class:list={[base]} />`,
  });
  expect(diagnostics.map((item) => item.split(" ").at(-1))).toStrictEqual([
    "m-[8px]",
    "m-[8px]",
    "m-[8px]",
  ]);
});

test("never changes lookup keys, directives, conditional keys or partial tokens", () => {
  const content = [
    '<div class="p-[16px]"></div>',
    '<div class={active ? "p-[16px]" : "p-2"}></div>',
    '<div class={lookup("p-[16px]")}></div>',
    "<div class:m-[16px]={active}></div>",
    '<div class="m-[16px] {extra}"></div>',
    '<div class={{"h-[16px]": active}}></div>',
    '<div class="m-&#91;16px&#93;"></div>',
  ];
  const vue = `<template><p class="p-[16px]" :class="lookup('m-[16px]')" /></template>`;
  const astro = `<p class:list={['p-[16px]', lookup('m-[16px]')]} />`;
  const files = { [SVELTE]: content.join("\n"), [VUE]: vue, [ASTRO]: astro };
  const fixed = eslint(
    { args: ["--fix"], files, rules },
    (root, diagnostics) => ({
      ...Object.fromEntries(
        Object.keys(files).map((file) => [
          file,
          readFileSync(join(root, file), "utf8"),
        ]),
      ),
      reports: diagnostics.map((d) => d.message.split(" ")[0]),
    }),
  );
  expect(fixed).toStrictEqual({
    [SVELTE]: content
      .join("\n")
      .replace("p-[16px]", "p-4")
      .replace("p-[16px]", "p-4"),
    [VUE]: vue.replace("p-[16px]", "p-4"),
    [ASTRO]: astro.replace("p-[16px]", "p-4"),
    reports: ["m-[16px]", "m-[16px]", "h-[16px]", "m-[16px]"],
  });
});

test("uses the same theme, shorthand and palette checks in all three templates", () => {
  const markup = '<div class="bg-gray-150 dark:bg-red-500 w-4 h-4"></div>';
  const result = eslint(
    {
      files: {
        "src/app.css":
          '@import "tailwindcss";\n@theme { --color-gray-100: #fff; }',
        [ASTRO]: markup,
        [SVELTE]: markup,
        [VUE]: `<template>${markup}</template>`,
      },
      rules: {
        "known-tokens": undefined,
        "no-theme-overrides": undefined,
        "prefer-shorthand": undefined,
        "semantic-tokens-only": undefined,
      },
    },
    (_, diagnostics) => diagnostics,
  );
  for (const filename of [ASTRO, SVELTE, VUE]) {
    expect(
      result
        .filter((item) => item.filename === filename)
        .map((item) => item.code)
        .toSorted(),
    ).toStrictEqual([
      "outtrue(known-tokens)",
      "outtrue(no-theme-overrides)",
      "outtrue(prefer-shorthand)",
      "outtrue(semantic-tokens-only)",
      "outtrue(semantic-tokens-only)",
    ]);
  }
});

test("counts script and template reports together once per file", () => {
  const script =
    'import {tv} from "tailwind-variants"; const styles=tv({base:"p-[4px]",defaultVariants:{size:"w-[9px]"}})';
  const markup = '<div class="w-[8px]"></div>';
  const files = {
    [SVELTE]: `<script>${script}</script>${markup}`,
    [VUE]: `<script setup>${script}</script><template>${markup}</template>`,
    [ASTRO]: `---\n${script}\n---\n${markup}`,
  };
  expect(
    eslint(
      {
        files,
        rules: {
          "no-raw-values": { baseline: { [SVELTE]: 2, [VUE]: 2, [ASTRO]: 2 } },
        },
      },
      (_, diagnostics) => diagnostics,
    ),
  ).toStrictEqual([]);
});

test("reports interpolated template literals but leaves native mixed attributes alone", () => {
  const literal = "`flex ${size}`";
  const files = {
    [SVELTE]: `<div class={${literal}}></div><div class="flex {size}"></div>`,
    [VUE]: `<template><div :class="${literal}"></div></template>`,
    [ASTRO]: `<div class=${literal}></div>`,
  };
  expect(
    eslint(
      { files, rules: { "no-template-classname": undefined } },
      (_, diagnostics) => diagnostics.map((d) => d.filename),
    ),
  ).toStrictEqual([ASTRO, SVELTE, VUE]);
});

const settings = {
  primitives: "src/components/ui",
  alias: { "$lib/": "src/", "~/": "src/" },
};

test("finds native primitives and checks classes on imports through aliases and barrels", () => {
  const diagnostics = eslint(
    {
      files: {
        "src/components/ui/button/button.svelte":
          '<button class="rounded"></button>',
        "src/components/ui/button/index.ts":
          'export { default as Button } from "./button.svelte";',
        "src/components/ui/BaseCard.vue":
          '<template><section class="rounded" /></template>',
        "src/components/ui/Input.vue":
          '<template><input class="rounded" /></template>',
        "src/components/ui/Button.astro": '<button class="rounded"></button>',
        "src/components/ui/Input.astro": '<input class="rounded" />',
        "src/components/ui/textarea.stories.svelte": "<div></div>",
        [SVELTE]: [
          '<script lang="ts">import { Button } from "$lib/components/ui/button";</script>',
          "<button>Save</button><textarea></textarea>",
          '<Button class="mt-2 bg-red-500">Save</Button>',
          '<Button class="mt-2 {extra} [&_svg]:size-4">Save</Button>',
        ].join("\n"),
        [VUE]: [
          '<script setup>import BaseCard from "~/components/ui/BaseCard.vue";</script>',
          '<template><base-card class="mt-2" :class="{\'bg-red-500\': active}"/><input /></template>',
        ].join("\n"),
        [ASTRO]:
          '---\nimport Input from "./components/ui/Input.astro";\n---\n<Input class:list={["mt-2", "bg-red-500"]} /><button>Save</button>',
      },
      settings,
      rules: {
        "no-rebuilt-primitives": undefined,
        "layout-only-classname": undefined,
        "no-reach-in-selectors": undefined,
      },
    },
    (_, reports) =>
      reports.map((d) => [d.filename, d.code, d.message.split(" ")[0]]),
  );
  expect(diagnostics).toStrictEqual([
    [ASTRO, "outtrue(layout-only-classname)", "class:list"],
    [ASTRO, "outtrue(no-rebuilt-primitives)", "<button>"],
    [SVELTE, "outtrue(no-rebuilt-primitives)", "<button>"],
    [SVELTE, "outtrue(layout-only-classname)", "class"],
    [SVELTE, "outtrue(no-reach-in-selectors)", "[&_svg]:size-4"],
    [VUE, "outtrue(layout-only-classname)", "class"],
    [VUE, "outtrue(no-rebuilt-primitives)", "<input>"],
  ]);
});

test("checks named composition parts but trusts slots, snippets and dynamic components", () => {
  const script = 'import * as Select from "$lib/components/ui/select";';
  const missing = "<Select.Root><Select.Trigger /></Select.Root>";
  const complete =
    "<Select.Root><Select.Trigger /><Select.Content /></Select.Root>";
  const slot = "<Select.Root><div><slot /></div></Select.Root>";
  const files = {
    [SVELTE]: [
      `<script>${script}</script>`,
      missing,
      complete,
      slot,
      "<Select.Root>{@render children?.()}</Select.Root>",
      "<Select.Root><svelte:component this={part} /></Select.Root>",
      "<Select.Root {...props} />",
    ].join("\n"),
    [VUE]: [
      `<script setup>${script}</script><template>`,
      missing,
      complete,
      slot,
      '<Select.Root><component :is="part" /></Select.Root>',
      '<Select.Root v-bind="$attrs" /></template>',
    ].join("\n"),
    [ASTRO]: [`---\n${script}\n---`, missing, complete, slot].join("\n"),
  };
  const reports = eslint(
    {
      files,
      folders: ["src/components/ui"],
      settings,
      rules: {
        "complete-composition": {
          parts: { "Select.Root": ["Select.Trigger", "Select.Content"] },
        },
      },
    },
    (_, diagnostics) => diagnostics.map((d) => [d.filename, d.line]),
  );
  expect(reports).toStrictEqual([
    [ASTRO, 4],
    [SVELTE, 2],
    [VUE, 2],
  ]);
});

test("checks icon buttons without guessing about labels, spreads or passed content", () => {
  const common = [
    "<Button><XIcon /></Button>",
    '<Button aria-label=""><XIcon /></Button>',
    '<Button aria-label="Close"><XIcon /></Button>',
    "<Button><svg><title>Close</title></svg></Button>",
    "<Button><XIcon /><slot /></Button>",
  ].join("\n");
  const files = {
    [SVELTE]: [
      common,
      '<Button aria-label="Close {name}"><XIcon /></Button>',
      "<Button bind:title={label}><XIcon /></Button>",
      "<Button {...rest}><XIcon /></Button>",
      "<Button><XIcon />{@render children?.()}</Button>",
    ].join("\n"),
    [VUE]: [
      "<template>",
      common,
      '<Button :aria-label="label"><XIcon /></Button>',
      '<Button v-bind="$attrs"><XIcon /></Button>',
      '<Button v-bind:[prop]="label"><XIcon /></Button>',
      "</template>",
    ].join("\n"),
    [ASTRO]: common,
  };
  const reports = eslint(
    { files, rules: { "icon-button-label": undefined } },
    (_, diagnostics) => diagnostics.map((d) => [d.filename, d.line]),
  );
  expect(reports).toStrictEqual([
    [ASTRO, 1],
    [ASTRO, 2],
    [SVELTE, 1],
    [SVELTE, 2],
    [VUE, 2],
    [VUE, 3],
  ]);
});

function labeledButtons(label: string) {
  return [
    `<Button><XIcon/><span class="hidden">${label}</span></Button>`,
    `<Button><XIcon/><span>${label}</span></Button>`,
    `<Button aria-label="Save"><XIcon/><span class="hidden">${label}</span></Button>`,
  ].join("\n");
}

test("keeps interpolated icon button labels available to screen readers", () => {
  const files = {
    [SVELTE]: labeledButtons("{label}"),
    [VUE]: `<template>${labeledButtons("{{ label }}")}</template>`,
  };
  const fixed = eslint(
    { args: ["--fix"], files, rules: { "icon-button-label": undefined } },
    (root, reports) => [
      reports,
      ...Object.keys(files).map((file) =>
        readFileSync(join(root, file), "utf8"),
      ),
    ],
  );
  expect(fixed).toStrictEqual([
    [],
    ...Object.values(files).map((source) =>
      source.replace('class="hidden"', 'class="sr-only"'),
    ),
  ]);
});

test("leaves uncertain controls, mixed overlays and primitives from other renderers alone", () => {
  const files = {
    "src/components/ui/dialog.svelte": "<dialog></dialog>",
    "src/components/ui/Input.vue": "<template><input /></template>",
    "src/components/ui/Button.svelte": "<button></button>",
    [SVELTE]: [
      '<div class="fixed inset-0" class:pointer-events-none={decorative}></div>',
      '<div class="fixed inset-0 {extra}"></div>',
      '<div class={active ? "fixed" : "inset-0"}></div>',
      '<div class="fixed inset-0" {...props}></div>',
      "<input />",
    ].join("\n"),
    [VUE]:
      '<template><button /><input :type="type" /><input v-bind="$attrs" /></template>',
    "src/page.tsx": "const App = () => <button />;",
  };
  expect(
    eslint(
      { files, settings, rules: { "no-rebuilt-primitives": undefined } },
      (_, diagnostics) => diagnostics,
    ),
  ).toStrictEqual([]);
});

test("treats a nested render tag and slot content as unknown", () => {
  const files = {
    [SVELTE]:
      '<script>import { Dialog } from "$lib/components/ui";</script><Dialog>{#if open}{@render children?.()}{/if}</Dialog>',
    [VUE]:
      '<script setup>import { Dialog } from "$lib/components/ui";</script><template><Dialog><slot/></Dialog></template>',
  };
  expect(
    eslint(
      {
        files,
        settings,
        folders: ["src/components/ui"],
        rules: { "complete-composition": { parts: { Dialog: ["Title"] } } },
      },
      (_, diagnostics) => diagnostics,
    ),
  ).toStrictEqual([]);
});

test("keeps a fix from changing which class a Svelte directive toggles", () => {
  const page = '<div class="p-[16px]" class:p-4={false}></div>';
  const result = eslint(
    { args: ["--fix"], files: { [SVELTE]: page }, rules },
    (root, reports) => [
      readFileSync(join(root, SVELTE), "utf8"),
      reports.length,
    ],
  );
  expect(result).toStrictEqual([page, 1]);
});

test("respects visible icon titles and local bindings on a button's text", () => {
  const title =
    '<Button><svg aria-hidden="false"><title>Save</title></svg></Button>';
  const script = 'const item="hidden";const items=["block"];';
  const files = {
    [SVELTE]: `<script>${script}</script>${title}{#each items as item}<Button><XIcon/><span class={item}>Save</span></Button>{/each}`,
    [VUE]: `<script setup>${script}</script><template>${title}<Button v-for="item of items"><XIcon/><span :class="item">Save</span></Button></template>`,
  };
  expect(
    eslint(
      { files, rules: { "icon-button-label": undefined } },
      (_, reports) => reports,
    ),
  ).toStrictEqual([]);
});

test("finds a named primitive exported through its folder index", () => {
  const files = {
    "src/components/ui/button/index.ts":
      'export { default as Button } from "./Root.svelte";',
    "src/components/ui/button/Root.svelte": "<button></button>",
    "src/components/ui/input/index.ts":
      'export { default as Field } from "./InputField.svelte";',
    "src/components/ui/input/InputField.svelte": "<input />",
    [SVELTE]: "<button>Save</button><input />",
    [VUE]: "<template><button /></template>",
  };
  expect(
    eslint(
      { files, settings, rules: { "no-rebuilt-primitives": undefined } },
      (_, reports) => reports.map((d) => d.message),
    ),
  ).toStrictEqual([
    "<button> rebuilds a primitive the design system already has. Use Button.",
  ]);
});

test("checks static utility classes with their surrounding direction and transition context", () => {
  const page =
    '<div class="transition-all ml-2"></div><div dir="rtl"><div class="ml-2"></div></div>';
  const files = {
    [SVELTE]: page,
    [VUE]: `<template>${page}</template>`,
    [ASTRO]: page,
  };
  const reports = eslint(
    {
      files,
      rules: {
        "logical-properties": undefined,
        "no-transition-all": undefined,
      },
    },
    (_, diagnostics) => diagnostics,
  );
  for (const filename of Object.keys(files)) {
    expect(
      reports
        .filter((d) => d.filename === filename)
        .map((d) => d.code)
        .toSorted(),
    ).toStrictEqual([
      "outtrue(logical-properties)",
      "outtrue(no-transition-all)",
    ]);
  }
});

test("checks unlabeled dialogs and autoplay while respecting dynamic labels and attributes", () => {
  const markup =
    '<dialog></dialog><dialog aria-label="Save"></dialog><video autoplay></video><video autoplay muted></video>';
  const files = {
    [SVELTE]: markup + "<dialog {...props}></dialog><dialog {title}></dialog>",
    [VUE]: `<template>${markup}<dialog :aria-label="label"/><dialog v-bind="$attrs" /></template>`,
    [ASTRO]: markup,
  };
  const reports = eslint(
    {
      files,
      rules: { "dialog-needs-name": undefined, "muted-autoplay": undefined },
    },
    (_, diagnostics) => diagnostics,
  );
  for (const filename of Object.keys(files))
    expect(
      reports.filter((d) => d.filename === filename).map((d) => d.code),
    ).toStrictEqual(["outtrue(dialog-needs-name)", "outtrue(muted-autoplay)"]);
});

test("uses native text, attributes and children for layout and accessibility checks", () => {
  const page = [
    '<div class="grid grid-cols-[auto_1fr]"><span>Name</span><p>averylongunbrokenword</p></div>',
    '<div class="grid grid-cols-[auto_1fr]"><span>Name</span><p class="min-w-0">averylongunbrokenword</p></div>',
    '<button disabled class="active:scale-95">Save</button>',
    '<span role="status" class="hidden">Loading</span>',
    '<svg role="img"></svg>',
    '<svg role="img"><title>Save</title></svg>',
  ].join("\n");
  const files = {
    [SVELTE]: page,
    [VUE]: `<template>${page}</template>`,
    [ASTRO]: page,
  };
  const reports = eslint(
    {
      files,
      rules: {
        "minmax-fr-tracks": undefined,
        "no-press-when-disabled": undefined,
        "no-hidden-live-region": undefined,
        "image-needs-name": undefined,
      },
    },
    (_, diagnostics) => diagnostics,
  );
  for (const filename of Object.keys(files)) {
    expect(
      reports
        .filter((d) => d.filename === filename)
        .map((d) => [d.line, d.code]),
    ).toStrictEqual([
      [1, "outtrue(minmax-fr-tracks)"],
      [3, "outtrue(no-press-when-disabled)"],
      [4, "outtrue(no-hidden-live-region)"],
      [5, "outtrue(image-needs-name)"],
    ]);
  }
});

test("ignores non-rendered classes, local slot values and calls without class semantics", () => {
  const script = 'const item = "p-[16px]";';
  expect(
    findings({
      [SVELTE]: `<script class="p-[5px]">${script}</script>
    {#snippet row(item)}<div class={item}></div>{/snippet}
    <p class:w-[4px]={0} class={false && "p-[9px]"}></p>
    <p class={lookup("p-[10px]")}></p>`,
      [VUE]: `<script setup>${script}</script><template><List v-slot="{item}"><p :class="item" /></List><p :title="'p-[3px]'" /></template>`,
      [ASTRO]:
        '<div class:list={[false && "p-[9px]", lookup("p-[2px]")]}></div>',
    }),
  ).toStrictEqual([]);
});

test("reads configured helpers and their constant arguments in each template", () => {
  const script = 'const base="p-[16px]";';
  const files = {
    [SVELTE]: `<script>${script}</script><div class={cx(base, "mb-[4px]")}></div>`,
    [VUE]: `<script setup>${script}</script><template><div :class="cx(base, 'mb-[4px]')" /></template>`,
    [ASTRO]: `---\n${script}\n---\n<div class:list={cx(base, 'mb-[4px]')} />`,
  };
  const diagnostics = eslint(
    { files, settings: { functions: ["cx"] }, rules },
    (_, reports) => reports,
  );
  expect(diagnostics.map((d) => d.message.split(" ")[0])).toStrictEqual([
    "p-[16px]",
    "mb-[4px]",
    "p-[16px]",
    "mb-[4px]",
    "p-[16px]",
    "mb-[4px]",
  ]);
});

test("keeps template files out of a different framework's primitive checks", () => {
  const files = {
    "src/components/ui/dialog.vue": "<template><dialog /></template>",
    "src/components/ui/Dialog.svelte":
      '<script module>export const DialogTitle = "Title"</script><dialog></dialog>',
    "src/components/ui/Input.astro": "<input />",
    "src/components/ui/INDEX.md":
      "- A modal: `ui/dialog.vue`\n- A dialog: `ui/Dialog.svelte`\n- An input: `ui/Input.astro`\n- Removed: `old.svelte`",
    "src/App.tsx": "const App = () => <input />;",
    "src/Dialog.tsx": "export const Dialog = () => <dialog />;",
  };
  const reports = eslint(
    {
      files,
      settings,
      rules: {
        "index-in-sync": { index: "src/components/ui/INDEX.md" },
        "no-duplicate-primitives": undefined,
        "no-rebuilt-primitives": undefined,
      },
    },
    (_, diagnostics) => diagnostics,
  );
  expect(reports.map((d) => d.message)).toStrictEqual([
    "src/components/ui/INDEX.md lists old.svelte and no component file matches it. Remove the line or fix the path.",
  ]);
});

test("keeps the edges of unquoted Astro attributes and skips unsafe edits", () => {
  const page = "<div class=xp-[16px]y></div><div class=p-[16px]></div>";
  expect(
    eslint(
      { args: ["--fix"], files: { [ASTRO]: page }, rules },
      (root, reports) => [
        readFileSync(join(root, ASTRO), "utf8"),
        reports.map((d) => d.column),
      ],
    ),
  ).toStrictEqual([page, [page.lastIndexOf("p-[16px]") + 1]]);
});

test("never mistakes a decoded entity for quotes around an unquoted Vue class", () => {
  const page = "<template><p class=p-[16px]&#9block /></template>";
  expect(
    eslint(
      { args: ["--fix"], files: { [VUE]: page }, rules },
      (root, reports) => [
        readFileSync(join(root, VUE), "utf8"),
        reports.map((d) => d.message.split(" ")[0]),
      ],
    ),
  ).toStrictEqual([page, ["p-[16px]"]]);
});

test("guards disabled presses in literal bindings and leaves encoded attributes intact", () => {
  const vue = `<template><button disabled :class="'active:scale-95'" /><button disabled class=active:scale-95&#9block /></template>`;
  const svelte = `<button disabled class={'active:scale-95'}></button>`;
  const files = {
    "package.json": JSON.stringify({
      devDependencies: { tailwindcss: "^4.1.0" },
    }),
    [VUE]: vue,
    [SVELTE]: svelte,
  };
  expect(
    eslint(
      {
        args: ["--fix"],
        files,
        rules: { "no-press-when-disabled": undefined },
      },
      (root, reports) => [
        readFileSync(join(root, VUE), "utf8"),
        readFileSync(join(root, SVELTE), "utf8"),
        reports.length,
      ],
    ),
  ).toStrictEqual([
    vue.replace("active:", "not-disabled:active:"),
    svelte.replace("active:", "not-disabled:active:"),
    1,
  ]);
});

test("finds helpers under unknown calls and leaves lookup arguments alone", () => {
  const script = 'const styles = cn(buttonVariants({class:"p-[16px]"}));';
  const expr = "wrap(cn('m-[8px]'), 'h-[12px]')";
  const files = {
    [SVELTE]: `<script>${script}</script><div class={${expr}}></div>`,
    [VUE]: `<script setup>${script}</script><template><div :class="${expr}"/></template>`,
    [ASTRO]: `---\n${script}\n---\n<div class:list={${expr}}></div>`,
  };
  expect(findings(files).map((line) => line.split(" ").at(-1))).toEqual(
    Object.keys(files).flatMap(() => ["p-[16px]", "m-[8px]"]),
  );
});

test("resolves primitive imports before markup and respects template component bindings", () => {
  const button = '<Button class="bg-red-500 [&_svg]:size-4"></Button>';
  const script = 'import {Button} from "$lib/components/ui/button";';
  const files = {
    [SVELTE]: `${button}\n{#each buttons as Button}${button}{/each}\n<script>${script}</script>`,
    [VUE]: `<script setup>${script}</script><template>\n${button}\n<div v-for="Button in buttons">${button}</div></template>`,
  };
  const reports = eslint(
    {
      files,
      folders: ["src/components/ui"],
      settings,
      rules: {
        "layout-only-classname": undefined,
        "no-reach-in-selectors": undefined,
        "complete-composition": { parts: { Button: ["Header"] } },
      },
    },
    (_, ds) => ds,
  );
  for (const [file, line] of [
    [SVELTE, 1],
    [VUE, 2],
  ] as const) {
    expect(
      reports.filter((d) => d.filename === file).map((d) => [d.line, d.code]),
    ).toEqual([
      [line, "outtrue(complete-composition)"],
      [line, "outtrue(layout-only-classname)"],
      [line, "outtrue(no-reach-in-selectors)"],
    ]);
  }
});

test("checks all class sources together before fixing a disabled press", () => {
  const files = {
    [ASTRO]:
      "<button disabled class:list={['active:scale-95']} class=\"disabled:pointer-events-none\">Push</button>",
    [SVELTE]:
      '<button disabled class="active:scale-95" class:disabled:pointer-events-none={true}>Push</button>',
    [VUE]:
      '<template><button disabled :class="[\'active:scale-95\']" class="disabled:scale-100">Push</button></template>',
  };
  expect(
    eslint(
      { files, rules: { "no-press-when-disabled": undefined } },
      (_, ds) => ds,
    ),
  ).toEqual([]);
});

const visibleLabels = (style: string) =>
  `<Button><XIcon/><span class="hidden" ${style}>Save</span></Button><span role="status" class="hidden" ${style}>Hi</span>`;

test("does not hide visible labels or flag live regions with display overrides", () => {
  const files = {
    [SVELTE]:
      visibleLabels('style:display="block"') +
      visibleLabels('style:display={expanded ? "block" : "none"}'),
    [VUE]: `<template>${visibleLabels(":style=\"{ display: 'block' }\"")}</template>`,
    [ASTRO]: visibleLabels('style="display:block"'),
  };
  expect(
    eslint(
      {
        files,
        args: ["--fix"],
        rules: {
          "icon-button-label": undefined,
          "no-hidden-live-region": undefined,
        },
      },
      (root, ds) => [
        ds,
        ...Object.keys(files).map((f) => readFileSync(join(root, f), "utf8")),
      ],
    ),
  ).toEqual([[], ...Object.values(files)]);
});

test("only checks whole rendered tokens in mixed text and toggled classes", () => {
  expect(
    findings({
      [SVELTE]: [
        "<div class=\"block {{'p-[16px]':true}}\"></div>",
        "<div class=\"block {['p-[16px]','px-[8px]']}\"></div>",
        '<div class="p-[16px]" class:p-[16px]={false}></div>',
      ].join("\n"),
    }),
  ).toEqual([]);
});

test("uses the imported tv binding in component scripts", () => {
  const script =
    'import { tv as variant } from "tailwind-variants"; variant({base:"p-[8px]"});const tv=({base})=>dict[base];tv({base:"p-[16px]"});';
  const files = {
    [SVELTE]: `<script>${script}</script>`,
    [VUE]: `<script setup>${script}</script><template><div/></template>`,
    [ASTRO]: `---\n${script}\n---\n<div/>`,
  };
  expect(findings(files).map((line) => line.split(" ").at(-1))).toEqual(
    Array(3).fill("p-[8px]"),
  );
});

test("keeps the element's edit restrictions on nested helpers and icon labels", () => {
  const page = [
    '<div class={wrap(cn("p-[16px]"))} class:p-4={false}></div>',
    '<div class={false && wrap(cn("p-[4px]"))}></div>',
    '<Button><XIcon/><span class="hidden" class:sr-only={false}>Save</span></Button>',
  ].join("\n");
  expect(
    eslint(
      {
        args: ["--fix"],
        files: { [SVELTE]: page },
        rules: { ...rules, "icon-button-label": undefined },
      },
      (root, ds) => [
        readFileSync(join(root, SVELTE), "utf8"),
        ds.map((d) => d.line),
      ],
    ),
  ).toEqual([page, [1, 3]]);
});
