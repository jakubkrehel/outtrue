# outtrue

[![npm downloads](https://img.shields.io/npm/dt/outtrue)](https://www.npmjs.com/package/outtrue)

Outtrue checks JSX and Tailwind code with Oxlint or ESLint. ESLint also checks [Svelte, Vue and Astro templates](#svelte-vue-and-astro). One plugin provides 92 rules. Every rule starts with `outtrue/` and tells you what to change.

## Get started

```sh
npm i -D oxlint outtrue
```

Start with this in `.oxlintrc.json`:

```json
{
  "extends": ["./node_modules/outtrue/configs/recommended.json"]
}
```

**Upgrading from 0.8.x?** `recommended` now combines general and design-system checks. Read the [migration guide](#migrating-from-08x) before updating.

## Presets

Start with `recommended` or `strict`. Add `opinionated` to either for house style.

| Preset        | Rules | When to use it                                                                                      |
| ------------- | ----: | --------------------------------------------------------------------------------------------------- |
| `recommended` |    47 | Check accessibility, broken behavior, root font smoothing and design-system conventions.            |
| `strict`      |    73 | Includes `recommended` and 26 more checks for practices with few exceptions.                        |
| `opinionated` |     7 | Add house style such as logical properties, smart punctuation and text wrapping.                    |
| `all`         |    92 | Run every rule, including eight more design-system checks and four rules that need project options. |

For stricter checks and house style with a custom primitives folder, use this configuration.

```json
{
  "extends": [
    "./node_modules/outtrue/configs/strict.json",
    "./node_modules/outtrue/configs/opinionated.json"
  ],
  "settings": { "outtrue": { "primitives": "src/components/ui" } }
}
```

To select individual rules, register the plugin once:

```json
{
  "jsPlugins": [{ "name": "outtrue", "specifier": "outtrue" }],
  "rules": {
    "outtrue/visible-focus": "error",
    "outtrue/no-raw-values": "error"
  }
}
```

Run `npx oxlint --fix` to apply automatic fixes. To adopt the rules gradually, [record a baseline](OPTIONS.md#existing-codebases).

## Migrating from 0.8.x

This is a breaking change. Import only `outtrue`, remove `outtrue/code` and register the plugin as `outtrue`. Use the same preset names for Oxlint JSON files and ESLint’s `outtrue.configs`.

| Previous preset    | Replacement                                                                                                                      |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `recommended`      | Keep `recommended`. It includes the original 15 design-system checks plus 32 general checks.                                     |
| `base`             | Enable `outtrue/no-raw-values`, `outtrue/layout-only-classname` and `outtrue/one-way-imports` individually.                      |
| `all`              | `all` now includes all 92 rules. For the original scope, select the 23 [design-system rules](#design-system-rules) individually. |
| `code-recommended` | Use `recommended` once, even if you previously extended both recommended presets.                                                |
| `code-strict`      | `strict` now includes `recommended`. Remove the extra preset if you used both.                                                   |
| `code-all`         | Use `all` for both groups or select the [general rules](#general-rules) individually.                                            |

- Rename `design-system/` to `outtrue/` in rule IDs, overrides, disable comments and namespaced baseline keys. Leave paths such as `src/design-system` unchanged.
- Move `settings["design-system"]` to `settings.outtrue`. Keep your existing folder and alias values.
- Rename `label-contains-text` to `label-in-name`. Remove `copy-terms`, `explicit-date-locale` and `no-typed-uppercase` from configs, comments and baselines.
- Existing bare baseline keys still work. New baselines use full rule IDs. Review the [rule changes](CHANGELOG.md#unreleased) before accepting new baseline counts.

## General rules

The tables list the smallest preset that enables each rule. `text-contrast` is a warning wherever it is enabled. The four rules marked `options` need [project-specific settings](OPTIONS.md#general-rules).

### Accessibility

| Rule                        | Reports                                                                                                                                                                           | Preset      |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `aria-label-needs-role`     | `aria-label` or `aria-labelledby` on a `div` or `span` with no `role`.                                                                                                            | recommended |
| `dialog-needs-name`         | A `role="dialog"` element or `<dialog>` with no accessible name.                                                                                                                  | recommended |
| `image-needs-name`          | An element with `role="img"` or `role="graphics-symbol"`, such as an `svg`, that has no accessible name.                                                                          | recommended |
| `label-in-name`             | An `aria-label` on a button or link that leaves out its visible text.                                                                                                             | recommended |
| `muted-autoplay`            | A video set to autoplay with both `muted` and `controls` off, including `muted={false}`.                                                                                          | recommended |
| `no-dangling-label`         | A label whose `htmlFor` matches no id in its file, such as `<Label htmlFor="radius-x">` beside `<Input id="radius">`.                                                             | recommended |
| `no-double-disabled`        | `disabled` and `aria-disabled` with the same value on one control.                                                                                                                | recommended |
| `no-hidden-focusable`       | `aria-hidden` on an element that holds a control Tab still reaches, such as `<div aria-hidden><Switch /></div>`.                                                                  | recommended |
| `no-hidden-live-region`     | A live region hidden with `hidden` or `invisible`, where `sr-only` belongs.                                                                                                       | recommended |
| `no-link-in-button-part`    | A Base UI `Close` part rendered as a link.                                                                                                                                        | recommended |
| `no-number-input-for-codes` | `type="number"` on a one-time code, card number, postcode or phone field.                                                                                                         | recommended |
| `no-paste-block`            | An `onPaste` handler that only calls `preventDefault()`, alone or with `stopPropagation()`.                                                                                       | recommended |
| `no-zoom-lock`              | `maximumScale: 1` or `userScalable: false` in a viewport.                                                                                                                         | recommended |
| `pausable-video`            | A `<video autoPlay loop>` with no `controls`, `ref`, `id` or handler that could pause it.                                                                                         | recommended |
| `reveal-on-focus`           | A control, or an element holding one, hidden with `opacity-0` until hover, such as `group-hover:opacity-100`, with no class that shows it on focus.                               | recommended |
| `visible-focus`             | `outline-none` on a control Tab reaches with no other focus style in its place. On Tailwind 4 an outline width alone, such as `focus-visible:outline-2`, draws nothing beside it. | recommended |
| `descriptive-link-text`     | A link whose whole text is `Click here`, `here`, `Learn more`, `Read more` or `More`.                                                                                             | strict      |
| `input-autocomplete`        | An email, password or phone `input` with no `autoComplete`.                                                                                                                       | strict      |
| `link-for-navigation`       | A button whose `onClick` only navigates, such as `() => router.push("/settings")`, where a link belongs.                                                                          | strict      |
| `min-hit-area`              | A button or link sized under 24px, such as `size-4`, with no padding and no `after:` hit area.                                                                                    | strict      |
| `no-redundant-aria-label`   | An `aria-label` that repeats the text its button, link or tab already shows, such as `<button aria-label="Save">Save</button>`.                                                   | strict      |
| `reduced-motion-scroll`     | `behavior: "smooth"` in `scrollTo` or `scrollIntoView` with no reduced-motion check around it, and `scroll-smooth` without `motion-safe:`.                                        | strict      |
| `stable-live-region`        | A `role="status"` or `aria-live="polite"` region rendered by a condition, such as `{message && <div role="status">}`.                                                             | strict      |
| `no-disabled-submit`        | A submit button disabled until the form is valid, such as `disabled={!isValid}`.                                                                                                  | opinionated |

### Layout

| Rule                    | Reports                                                                                                                                                  | Preset      |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `minmax-fr-tracks`      | A bare `1fr` track in `grid-cols-[...]` or a `gridTemplateColumns` style, which grows to fit a long word where `minmax(0,1fr)` lets it shrink.           | strict      |
| `no-squashed-icons`     | An icon, `svg`, dot or checkbox without `shrink-0` in a one-line flex row beside text that can grow and squash it.                                       | strict      |
| `no-w-screen`           | `w-screen` on an element that is not fixed, capped or clipped.                                                                                           | strict      |
| `overlay-fits-viewport` | A `fixed` panel centered with `top-1/2 -translate-y-1/2` or by a `fixed inset-0` wrapper, with no height cap and no scroll, so a tall dialog is cut off. | strict      |
| `logical-properties`    | A class that names a physical side, such as `ml-4` or `text-left`. `oxlint --fix` writes `ms-4` and `text-start`.                                        | opinionated |

### Typography

| Rule                         | Reports                                                                                                                                                                    | Preset      |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `antialiased-on-root`        | `antialiased` on anything but `<html>` or `<body>`.                                                                                                                        | recommended |
| `complete-truncation`        | `text-ellipsis` without `overflow-hidden` and `whitespace-nowrap`, `WebkitLineClamp` without `display: -webkit-box`, and `truncate` text in a flex item with no `min-w-0`. | recommended |
| `font-preload-crossorigin`   | A font preload `<link>` with no `crossOrigin`.                                                                                                                             | recommended |
| `input-16px-on-mobile`       | An `input`, `textarea` or `select` under 16px on small screens, such as `text-sm`, which makes iOS Safari zoom the page.                                                   | recommended |
| `no-low-level-font-settings` | `font-feature-settings` or `font-variation-settings` for a feature with its own property, such as `"tnum"` for `tabular-nums`.                                             | strict      |
| `tabular-numbers`            | A formatted number in a timer or table cell without `tabular-nums`.                                                                                                        | strict      |
| `woff2-fonts`                | A `.ttf`, `.otf` or `.woff` file loaded with `next/font/local`.                                                                                                            | strict      |
| `smart-punctuation`          | `...`, straight quotes and apostrophes, a hyphen in a range such as `5-7` and `--` in copy. `oxlint --fix` writes `…`, `’`, `“ ”`, `–` and `—`.                            | opinionated |
| `text-wrap`                  | A heading without `text-balance` or a short description without `text-pretty`.                                                                                             | opinionated |
| `uppercase-tracking`         | `uppercase` on text of 14px or less with no letter spacing, such as `text-xs uppercase`.                                                                                   | opinionated |

### Colors

| Rule                         | Reports                                                                                                                                                                     | Preset      |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `dark-variant-matches-theme` | A `dark:` class when `@custom-variant dark` and the theme's dark color tokens switch on different things, such as a `.dark` class over tokens under `prefers-color-scheme`. | recommended |
| `text-contrast`              | Low text contrast in either theme. Uses APCA with separate thresholds for body text, control labels and display type. WCAG AA and AAA are opt-in.                           | recommended |

### UI

| Rule                     | Reports                                                                                                                                        | Preset      |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `no-dead-variants`       | A variant the element can never match, such as `before:` on an `input` or `disabled:` on a link.                                               | recommended |
| `concentric-radius`      | Mismatched radii within 8px of a rounded corner, or uneven insets on a sized first child in a flex or grid layout.                             | strict      |
| `contain-overlay-scroll` | A menu, select, popover or fixed panel that scrolls with no `overscroll-contain`, such as `<Menu.Popup className="max-h-80 overflow-y-auto">`. | strict      |
| `no-sticky-hover`        | A state set to `true` in `onMouseEnter` and `false` in `onMouseLeave`, such as `setIsHovered(true)`, which a tap on a touch screen leaves on.  | strict      |
| `sized-next-image`       | A `next/image` with `fill` and no `sizes`, or a `width` far above the size it renders at.                                                      | strict      |

### Motion

| Rule                         | Reports                                                                                                                                                                                                 | Preset      |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `inert-when-invisible`       | A Motion button, field or link whose `animate` fades it to `opacity: 0` while it stays in the tab order, with no `inert`.                                                                               | recommended |
| `keyed-presence-children`    | A ternary inside `AnimatePresence` whose branches share a `key` or have none, or a Motion element with `exit` that always renders inside it, so its exit never plays.                                   | recommended |
| `lazy-motion-features`       | `layout`, `layoutId`, `drag` or a pan handler such as `onPan` on an `m` element where `LazyMotion` loads `domAnimation`.                                                                                | recommended |
| `no-measure-on-animated`     | A `useMeasure` ref on the element whose height or width is set from that measurement.                                                                                                                   | recommended |
| `no-press-when-disabled`     | An `active:scale-*` press on a `button` or a Base UI or Radix part that can be disabled, with no `not-disabled:` or `not-data-disabled:` guard.                                                         | recommended |
| `transition-covers-change`   | `transition-[transform]` beside `hover:scale-105`, which Tailwind 4 writes as its own property.                                                                                                         | recommended |
| `unique-layout-id`           | One literal `layoutId` on every item a `map` renders.                                                                                                                                                   | recommended |
| `valid-transition-list`      | A `transition-[...]` or `will-change-[...]` list that writes no CSS, such as `transition-[transform, colors]`.                                                                                          | recommended |
| `while-drag-needs-drag`      | `whileDrag` on an element with no `drag`.                                                                                                                                                               | recommended |
| `no-layout-animation`        | A transition or Motion target that animates min/max sizes, positions, margins, gaps or padding. Allows width and height. Also flags ineffective `will-change` hints.                                    | strict      |
| `no-layout-id-enter-exit`    | `initial` or `exit` on an element with `layoutId`.                                                                                                                                                      | strict      |
| `no-theme-switch-transition` | A next-themes `ThemeProvider` without `disableTransitionOnChange`.                                                                                                                                      | strict      |
| `no-transition-all`          | `transition-all` or a style `transition: "all …"`, with the class or property that covers what changes.                                                                                                 | strict      |
| `origin-from-trigger`        | A Base UI or Radix popup that scales in with no `origin-*` class, or with `origin-center`.                                                                                                              | strict      |
| `reduced-motion-guard`       | A Motion element that moves, scales, blurs or animates `layout` in a project with no `<MotionConfig reducedMotion="user">`, and a `transform` string that changes, which `MotionConfig` leaves running. | strict      |
| `touch-action-on-drag`       | An element that follows a drag and sets no `touch-action`.                                                                                                                                              | strict      |
| `cross-fade-will-change`     | An icon swapped inside `AnimatePresence` without `will-change-transform`.                                                                                                                               | opinionated |
| `spring-tokens`              | `type: "spring"` written inline instead of imported from the motion tokens.                                                                                                                             | options     |

### Codebase

| Rule                   | Reports                                                                                                         | Preset      |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- | ----------- |
| `disable-needs-reason` | An `oxlint-disable` or `eslint-disable` comment with no `-- reason`.                                            | strict      |
| `no-comments`          | A comment that is not a lint, type or bundler directive. A run of `//` lines counts once.                       | opinionated |
| `dev-only-imports`     | A dev tool imported statically, or a dev-only route with no production guard.                                   | options     |
| `restricted-classes`   | A class or variant the project does not write, with its replacement, such as `hover:` for `hover-hover:hover:`. | options     |
| `scoped-imports`       | A module imported outside the files it is allowed in, such as a service-role database client.                   | options     |

## Design system rules

`recommended` and `strict` include 15 of these 23 rules. The remaining eight are available individually or in `all`.

### Tokens

| Rule                   | Reports                                                                                                                                                                     | Config      |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `no-raw-values`        | Hardcoded lengths and colors in classes, attributes and inline styles, including a color in a `data-*` attribute and a value Tailwind names, such as `w-[50%]` for `w-1/2`. | recommended |
| `known-tokens`         | A color the theme does not define: a step such as `bg-gray-150`, or a name such as `bg-red-background` or `border-zin-500`.                                                 | recommended |
| `no-inline-style`      | A fixed value in a `style` object.                                                                                                                                          | all         |
| `no-theme-overrides`   | A color set for one theme at the call site, such as `dark:bg-gray-900`.                                                                                                     | all         |
| `semantic-tokens-only` | A raw palette class such as `text-gray-900` outside the design system.                                                                                                      | all         |

### Primitives

| Rule                      | Reports                                                                                                                                                                  | Config      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| `layout-only-classname`   | A `className` or `class` that restyles a primitive instead of placing it.                                                                                                | recommended |
| `classname-passthrough`   | A primitive that accepts `className` or `class` and never applies it.                                                                                                    | recommended |
| `closed-variants`         | A `variant` or `size` prop typed as any string.                                                                                                                          | recommended |
| `icon-button-label`       | An icon-only button with no `aria-label` or `title`, or an empty one, and a button whose text is hidden on small screens, such as `<span className="hidden lg:inline">`. | recommended |
| `no-duplicate-primitives` | A component file named like a primitive, such as `billing/button.tsx`.                                                                                                   | recommended |
| `no-rebuilt-primitives`   | A raw `<button>`, `<input>`, `<label>`, `<kbd>` or `<hr>`, or a hand-built overlay, where a primitive exists.                                                            | recommended |
| `primitive-naming`        | A primitive named after a page or a variant, such as `pricing-card-pro`.                                                                                                 | recommended |
| `complete-composition`    | A composable component used without a required part.                                                                                                                     | all         |
| `index-in-sync`           | A component missing from the index, an index line with no description, or a line whose file is gone.                                                                     | all         |
| `no-boolean-variants`     | A primitive prop such as `isPrimary` or `large` where a `variant` or `size` value belongs.                                                                               | all         |
| `no-deprecated`           | A component, prop or import path listed in your deprecation settings.                                                                                                    | all         |

### Imports

| Rule                       | Reports                                                                           | Config      |
| -------------------------- | --------------------------------------------------------------------------------- | ----------- |
| `one-way-imports`          | An import from a level above.                                                     | recommended |
| `wrapped-libraries`        | A library the design system wraps, such as Base UI or Radix, imported outside it. | recommended |
| `no-cross-surface-imports` | One part of the product importing a component from another.                       | all         |

### Classes

| Rule                    | Reports                                                                                                  | Config      |
| ----------------------- | -------------------------------------------------------------------------------------------------------- | ----------- |
| `no-important`          | The `!` modifier.                                                                                        | recommended |
| `no-reach-in-selectors` | A class that styles the inside of a primitive, such as `[&_svg]:size-4`.                                 | recommended |
| `no-template-classname` | A `className` or `class` built with a template literal.                                                  | recommended |
| `prefer-shorthand`      | `w-4 h-4`, a full height written as `h-screen` or `100vh` where `dvh` belongs, and an arbitrary `z-[n]`. | recommended |

Every rule has options for your folders, names and exceptions. They are in [OPTIONS.md](OPTIONS.md), along with how to adopt the rules in a codebase that already breaks them.

## Configure your design system

Rules that need primitives activate when their default folder exists under `src/design-system`. Other checks, such as `no-raw-values`, run without it. Set `settings.outtrue.primitives` when your components live elsewhere. Outtrue reports an explicitly configured folder that it cannot find.

```tsx
<Button className="mt-[16px] rounded-full">Save</Button>
```

With `recommended`, `outtrue/no-raw-values` suggests `mt-4` on a default spacing scale. `outtrue/layout-only-classname` flags `rounded-full` because it changes the button’s appearance. Use a button variant for the shape.

Primitives are the components the design system owns, such as `Button` and `Dialog`. `primitives` is the folder that holds them, and `alias` maps an import prefix to a folder, so `@/components/ui/button` is read as `src/components/ui/button`. The default alias is `@/` to `src/`.

```json
{
  "extends": ["./node_modules/outtrue/configs/recommended.json"],
  "settings": {
    "outtrue": {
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
    "outtrue": {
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
  "settings": { "outtrue": { "primitives": "src/components/ui" } }
}
```

That is `apps/web/src/components/ui` for `apps/web` and `apps/docs/src/components/ui` for `apps/docs`. A folder written from the repo root, such as `apps/web/src/components/ui`, still works and prints a deprecation notice once.

`withBaseline`, which applies the baseline, goes in `oxlint.config.ts`, which needs Node 22.18 or later. See [OPTIONS.md](OPTIONS.md#existing-codebases).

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
  plugins: { outtrue },
  rules: outtrue.configs.recommended.rules,
});
```

To combine presets in ESLint, spread their rules into the same object:

```js
const rules = {
  ...outtrue.configs.strict.rules,
  ...outtrue.configs.opinionated.rules,
};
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

### Svelte, Vue and Astro

Use the ESLint parser for each framework in your project. If your ESLint config already sets the parser for those files, add the Outtrue plugin and rules to that config. Otherwise install the parser you need alongside the packages above.

| Files     | Install                         | Classes Outtrue reads                                                  |
| --------- | ------------------------------- | ---------------------------------------------------------------------- |
| `.svelte` | `npm i -D svelte-eslint-parser` | `class="…"`, `class={…}`, mixed text and expressions, and `class:name` |
| `.vue`    | `npm i -D vue-eslint-parser`    | `class`, `:class` and `v-bind:class`                                   |
| `.astro`  | `npm i -D astro-eslint-parser`  | `class` and `class:list`                                               |

For a project with all three, use this in `eslint.config.mjs`. Remove the imports and entries for frameworks you don't use.

```js
import parser from "@typescript-eslint/parser";
import * as astro from "astro-eslint-parser";
import { defineConfig } from "eslint/config";
import outtrue from "outtrue";
import * as svelte from "svelte-eslint-parser";
import * as vue from "vue-eslint-parser";

const templates = { astro, svelte, vue };

export default defineConfig(
  Object.entries(templates).map(([extension, framework]) => ({
    files: [`**/*.${extension}`],
    languageOptions: {
      parser: framework,
      parserOptions: { parser, extraFileExtensions: [`.${extension}`] },
    },
    plugins: { outtrue },
    rules: outtrue.configs.recommended.rules,
  })),
);
```

For shadcn-svelte components in `src/components/ui`, add `settings: { outtrue: { primitives: "src/components/ui" } }` beside `rules`. Set [import aliases](OPTIONS.md) to match your project.

Run `npx eslint .` to check templates. On these files Oxlint supplies script code to the plugin, so its output and the baseline generated from it omit template findings.

The class rules read literal strings, arrays, object keys and conditional branches. They leave incomplete tokens such as `mt-{size}` alone. Component checks include `no-rebuilt-primitives`, `layout-only-classname`, `no-reach-in-selectors`, `complete-composition` and `icon-button-label`. Rules that depend on React or JSX syntax still require that syntax.

Releases are listed in [CHANGELOG.md](CHANGELOG.md).

<a href="https://interfaces.dev/?utm_source=outtrue">
  <img width="320" height="168" alt="interfaces.dev" src="https://ho1jr3x2dcwdu3t5.public.blob.vercel-storage.com/og-readme.png" />
</a>

Read more in [Interfaces](https://interfaces.dev/?utm_source=outtrue), the first design engineering magazine.

## License

MIT
