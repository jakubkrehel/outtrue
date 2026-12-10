# outtrue

[![npm downloads](https://img.shields.io/npm/dt/outtrue)](https://www.npmjs.com/package/outtrue)

Oxlint rules that keep your code on your design system. Every error names the fix, so agents and people correct it in the same run.

```tsx
<Button className="mt-[16px] rounded-full">Save</Button>
```

```
error design-system(no-raw-values): mt-[16px] hardcodes a length. 16px is mt-4 on the spacing scale.
error design-system(layout-only-classname): className on <Button> can only place it or arrange its children: margin, size, position and flex or grid layout. rounded-full restyles the component. Use a prop, or add a variant in @/components/ui/button.
```

The rules are written for React and Tailwind v4. The class rules read Tailwind class names in `className`, and in `class` as Solid, Preact and Qwik write it. `oxlint --fix` writes v4 names. The import, component and attribute rules work with any styling. Oxlint `>=1.92.0 <2` is supported.

```sh
npm i -D oxlint outtrue
```

```json
{
  "extends": ["./node_modules/outtrue/configs/recommended.json"],
  "settings": { "design-system": { "primitives": "src/components/ui" } }
}
```

Set `primitives` to the folder that holds yours. The default is `src/design-system`, or `@/design-system` through your `alias`. A folder that does not exist is reported as an error.

## First run

A codebase that has never seen the rules will break some of them. Let Oxlint rewrite what has one exact replacement, then read what is left:

```sh
npx oxlint --fix
```

To fix the rest over time, record it in a baseline so only new violations fail. See [OPTIONS.md](OPTIONS.md#existing-codebases).

## Configuration

Primitives are the components the design system owns, such as `Button` and `Dialog`. `primitives` is the folder that holds them, and `alias` maps an import prefix to a folder, so `@/components/ui/button` is read as `src/components/ui/button`. The default alias is `@/` to `src/`.

```json
{
  "extends": ["./node_modules/outtrue/configs/recommended.json"],
  "settings": {
    "design-system": {
      "alias": { "~/": "app/" },
      "primitives": "~/components/ui"
    }
  }
}
```

A project with no `src` folder, where `@/components/ui/button` is `components/ui/button`, points the alias at the root:

```json
{
  "extends": ["./node_modules/outtrue/configs/recommended.json"],
  "settings": {
    "design-system": {
      "alias": { "@/": "" },
      "primitives": "@/components/ui"
    }
  }
}
```

Folders are read from the nearest `package.json`, so in a monorepo linted from its root one setting covers every package:

```json
{
  "extends": ["./node_modules/outtrue/configs/recommended.json"],
  "settings": { "design-system": { "primitives": "src/components/ui" } }
}
```

That is `apps/web/src/components/ui` for `apps/web` and `apps/docs/src/components/ui` for `apps/docs`. A folder written from the repo root, such as `apps/web/src/components/ui`, still works and prints a deprecation notice once.

`withBaseline`, which applies the baseline, goes in `oxlint.config.ts`, which needs Node 22.18 or later. See [OPTIONS.md](OPTIONS.md#existing-codebases).

There are three configs. `base` has the three rules to start with, `recommended` adds twelve more and `all` turns on all twenty-three.

Current list of rules:

- `no-raw-values`: hardcoded lengths and colors in classes, attributes and inline styles. A color in a `data-*` attribute counts too, since it skips the tokens the same way.
- `layout-only-classname`: a `className` or `class` that restyles a primitive instead of placing it.
- `one-way-imports`: an import from a level above.
- `no-rebuilt-primitives`: a raw `<button>`, `<input>` or hand-built overlay where a primitive exists.
- `no-duplicate-primitives`: a component file named like a primitive, such as `billing/button.tsx`.
- `wrapped-libraries`: a library the design system wraps, such as Base UI or Radix, imported outside it.
- `index-in-sync`: a component missing from the index or an index line whose file is gone.
- `complete-composition`: a composable component used without a required part.
- `closed-variants`: a `variant` or `size` prop typed as any string.
- `semantic-tokens-only`: a raw palette class such as `text-gray-900` outside the design system.
- `no-deprecated`: a deprecated component, prop or import path.
- `primitive-naming`: a primitive named after a page or a variant, such as `pricing-card-pro`.
- `no-boolean-variants`: a primitive prop such as `isPrimary` or `large` where a `variant` or `size` value belongs.
- `no-theme-overrides`: a color set for one theme at the call site, such as `dark:bg-gray-900`.
- `prefer-shorthand`: `w-4 h-4`, `h-screen` and an arbitrary `z-[n]`.
- `no-template-classname`: a `className` or `class` built with a template literal.
- `icon-button-label`: an icon-only button with no `aria-label` or `title`, or an empty one.
- `no-cross-surface-imports`: one part of the product importing a component from another.
- `no-reach-in-selectors`: a class that styles the inside of a primitive, such as `[&_svg]:size-4`.
- `known-tokens`: a color step the theme does not define, such as `bg-gray-150`.
- `classname-passthrough`: a primitive that accepts `className` or `class` and never applies it.
- `no-important`: the `!` modifier.
- `no-inline-style`: a fixed value in a `style` object.

Every rule has options for your folders, names and exceptions. They are in [OPTIONS.md](OPTIONS.md), along with how to adopt the rules in a codebase that already breaks them.

## Rules outside the design system

A second plugin, `outtrue`, holds fifty-one rules for comments, imports, motion, accessibility, type, layout, Next.js and copy. It is loaded from `outtrue/code` and its rules are `outtrue/<rule>`, so you turn it on separately from the design-system rules, or on its own:

```json
{
  "extends": [
    "./node_modules/outtrue/configs/recommended.json",
    "./node_modules/outtrue/configs/code-recommended.json"
  ]
}
```

`code-recommended` has the nineteen rules that are safe on a codebase that has never seen them. They report code that does nothing or is not announced, such as `valid-transition-list`, `no-dead-variants` and `dialog-needs-name`. `code-strict` has seven more for accessibility, type and layout that ask for a change of habit, such as `min-hit-area` and `logical-properties`. Extend it beside `code-recommended`. `code-all` turns on all fifty-one. To pick single rules, register the plugin and name them:

```json
{
  "jsPlugins": [{ "name": "outtrue", "specifier": "outtrue/code" }],
  "rules": { "outtrue/no-comments": "error" }
}
```

Current list of rules:

- `no-comments`: a comment that is not a lint, type or bundler directive. A run of `//` lines counts once.
- `disable-needs-reason`: an `oxlint-disable` or `eslint-disable` comment with no `-- reason`.
- `valid-transition-list`: a `transition-[...]` or `will-change-[...]` list that writes no CSS, such as `transition-[transform, colors]`.
- `no-transition-all`: `transition-all`, with the class that covers what changes.
- `scoped-imports`: a module imported outside the files it is allowed in, such as a service-role database client.
- `restricted-classes`: a class or variant the project does not write, with its replacement, such as `hover:` for `hover-hover:hover:`.
- `spring-tokens`: `type: "spring"` written inline instead of imported from the motion tokens.
- `concentric-radius`: a rounded element inside a padded, rounded one whose radius is not the outer radius less the padding, when the padding is 8px or less. Also a sized first child that sits further from one edge of its corner than the other.
- `cross-fade-will-change`: an icon swapped inside `AnimatePresence` without `will-change-transform`.
- `dev-only-imports`: a dev tool imported statically, or a dev-only route with no production guard.
- `sized-next-image`: a `next/image` with `fill` and no `sizes`, or a `width` far above the size it renders at.
- `touch-action-on-drag`: an element that follows a drag and sets no `touch-action`.
- `copy-terms`: a word or character the project's copy does not use, such as an em dash or a misspelt product name.
- `no-zoom-lock`: `maximumScale: 1` or `userScalable: false` in a viewport.
- `explicit-date-locale`: `toLocaleDateString()` or `toLocaleTimeString()` with no arguments.
- `no-layout-id-enter-exit`: `initial` or `exit` on an element with `layoutId`.
- `no-link-in-button-part`: a Base UI `Close` part rendered as a link.
- `no-paste-block`: an `onPaste` handler that only calls `preventDefault()`.
- `aria-label-needs-role`: `aria-label` or `aria-labelledby` on a `div` or `span` with no `role`.
- `label-contains-text`: an `aria-label` on a button or link that leaves out its visible text.
- `dialog-needs-name`: a `role="dialog"` element or `<dialog>` with no accessible name.
- `no-hidden-live-region`: a live region hidden with `hidden` or `invisible`, where `sr-only` belongs.
- `no-double-disabled`: `disabled` and `aria-disabled` with the same value on one control.
- `no-disabled-submit`: a submit button disabled until the form is valid, such as `disabled={!isValid}`.
- `no-number-input-for-codes`: `type="number"` on a one-time code, card number, postcode or phone field.
- `muted-autoplay`: `<video autoPlay>` with no `muted`.
- `no-dead-variants`: a variant the element can never match, such as `before:` on an `input` or `disabled:` on a link.
- `complete-truncation`: `text-ellipsis` without `overflow-hidden` and `whitespace-nowrap`, or `WebkitLineClamp` without `display: -webkit-box`.
- `transition-covers-change`: `transition-[transform]` beside `hover:scale-105`, which Tailwind 4 writes as its own property.
- `no-w-screen`: `w-screen` on an element that is not fixed, capped or clipped.
- `origin-from-trigger`: a Base UI or Radix popup that scales in with no `origin-*` class.
- `tabular-numbers`: a number from `toFixed()`, `toLocaleString()` or `padStart()` shown without `tabular-nums`.
- `text-wrap`: a heading without `text-balance` or a paragraph without `text-pretty`.
- `no-low-level-font-settings`: `font-feature-settings` or `font-variation-settings` for a feature with its own property, such as `"tnum"` for `tabular-nums`.
- `woff2-fonts`: a `.ttf` or `.otf` file loaded with `next/font/local`.
- `font-preload-crossorigin`: a font preload `<link>` with no `crossOrigin`.
- `smart-punctuation`: `...`, a straight apostrophe or straight quotes in copy. `oxlint --fix` writes `…`, `’` and `“ ”`.
- `no-typed-uppercase`: copy typed in capitals, where the `uppercase` class belongs.
- `no-theme-switch-transition`: a next-themes `ThemeProvider` without `disableTransitionOnChange`.
- `unique-layout-id`: one literal `layoutId` on every item a `map` renders.
- `keyed-presence-children`: a ternary directly inside `AnimatePresence` with a branch that has no `key`.
- `while-drag-needs-drag`: `whileDrag` on an element with no `drag`.
- `no-measure-on-animated`: a `useMeasure` ref on the element whose height or width is set from that measurement.
- `lazy-motion-features`: `layout`, `layoutId` or `drag` on an `m` element where `LazyMotion` loads `domAnimation`.
- `min-hit-area`: a button or link sized under 24px, such as `size-4`, with no padding and no `after:` hit area.
- `input-autocomplete`: an email, password or phone `input` with no `autoComplete`.
- `stable-live-region`: a `role="status"` or `aria-live="polite"` region rendered by a condition, such as `{message && <div role="status">}`.
- `descriptive-link-text`: a link whose whole text is `Click here`, `here`, `Learn more`, `Read more` or `More`.
- `input-16px-on-mobile`: an `input`, `textarea` or `select` under 16px on small screens, such as `text-sm`, which makes iOS Safari zoom the page.
- `antialiased-on-root`: `antialiased` on anything but `<html>` or `<body>`.
- `logical-properties`: a class that names a physical side, such as `ml-4` or `text-left`. `oxlint --fix` writes `ms-4` and `text-start`.

`scoped-imports`, `restricted-classes`, `spring-tokens`, `copy-terms` and `dev-only-imports` report nothing until they are given the project's names. Their options are in [OPTIONS.md](OPTIONS.md#the-outtrue-plugin).

## ESLint

Oxlint is the default, and the same rules run under ESLint 9.30 or later with a flat config and `@typescript-eslint/parser` 8.40 or later. They report the same messages in the same places.

```sh
npm i -D eslint @typescript-eslint/parser outtrue
```

Create `eslint.config.mjs`:

```js
import parser from "@typescript-eslint/parser";
import { defineConfig } from "eslint/config";
import outtrue from "outtrue";

export default defineConfig({
  files: ["**/*.{js,jsx,ts,tsx}"],
  languageOptions: {
    parser,
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
  plugins: { "design-system": outtrue },
  rules: outtrue.configs.recommended.rules,
  settings: { "design-system": { primitives: "src/components/ui" } },
});
```

Register the plugin as `design-system`. The rule ids in the shipped configs, the ids in disable comments and the `settings` key all use that name. Take `rules` from `outtrue.configs.base`, `outtrue.configs.recommended` or `outtrue.configs.all`. They are typed, so the config needs no cast. The options and `settings["design-system"]` are the ones in [OPTIONS.md](OPTIONS.md), and `eslint --fix` writes the same fixes.

The second plugin is the default export of `outtrue/code`. Register it as `outtrue` and take `rules` from its `configs.recommended`, `configs.strict` or `configs.all`:

```js
import code from "outtrue/code";

export default defineConfig({
  plugins: { "design-system": outtrue, outtrue: code },
  rules: {
    ...outtrue.configs.recommended.rules,
    ...code.configs.recommended.rules,
  },
});
```

Disable comments are `eslint-disable`, since ESLint does not read `oxlint-disable`. `outtrue-baseline` reads Oxlint's JSON output, so write the baseline file with Oxlint.

`@typescript-eslint/parser` does not support TypeScript 7 yet. On a TypeScript 7 project, alias `typescript` to `@typescript/typescript6` and install TypeScript 7 as `@typescript/native`, so `tsc` stays on 7:

```json
{
  "devDependencies": {
    "@typescript/native": "npm:typescript@7",
    "typescript": "npm:@typescript/typescript6"
  }
}
```

Releases are listed in [CHANGELOG.md](CHANGELOG.md).

<a href="https://interfaces.dev/?utm_source=outtrue">
  <img width="320" height="168" alt="interfaces.dev" src="https://ho1jr3x2dcwdu3t5.public.blob.vercel-storage.com/og-readme.png" />
</a>

Read more in [Interfaces](https://interfaces.dev/?utm_source=outtrue), the first design engineering magazine.

## License

MIT
