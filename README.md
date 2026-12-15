# Outtrue

[![npm downloads](https://img.shields.io/npm/dt/outtrue)](https://www.npmjs.com/package/outtrue)

Outtrue adds 81 rules to Oxlint and ESLint for accessibility, layout and design systems. It checks JSX and Tailwind classes. ESLint also checks Svelte, Vue and Astro templates.

For example, `outtrue/no-raw-values` suggests `mt-4` for `mt-[16px]` on the default spacing scale.

[Oxlint](#oxlint) · [ESLint](#eslint) · [Svelte, Vue and Astro](#svelte-vue-and-astro) · [Rules](#rules) · [Options](OPTIONS.md) · [Changelog](CHANGELOG.md)

## Get started

### Oxlint

```sh
npm i -D oxlint outtrue
```

Add the recommended preset to `.oxlintrc.json` and run `npx oxlint`.

```json
{
  "extends": ["./node_modules/outtrue/configs/recommended.json"]
}
```

### ESLint

```sh
npm i -D eslint @typescript-eslint/parser outtrue
```

Add Outtrue to `eslint.config.mjs` and run `npx eslint .`. Use ESLint 9.30+ and `@typescript-eslint/parser` 8.40+.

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

<details>
<summary>Using TypeScript 7</summary>

If your parser requires TypeScript 6, use these aliases to keep `tsc` on 7.

```json
{
  "devDependencies": {
    "@typescript/native": "npm:typescript@7",
    "typescript": "npm:@typescript/typescript6"
  }
}
```

</details>

### Svelte, Vue and Astro

Use ESLint to check markup and scripts. Oxlint checks scripts only in these files. Install the [ESLint dependencies](#eslint) and the parser for each framework you use. If you already have a parser, add `plugins` and `rules` to its config.

| Files     | Install                         | Classes Outtrue reads                                                  |
| --------- | ------------------------------- | ---------------------------------------------------------------------- |
| `.svelte` | `npm i -D svelte-eslint-parser` | `class="…"`, `class={…}`, mixed text and expressions, and `class:name` |
| `.vue`    | `npm i -D vue-eslint-parser`    | `class`, `:class` and `v-bind:class`                                   |
| `.astro`  | `npm i -D astro-eslint-parser`  | `class` and `class:list`                                               |

<details>
<summary>ESLint config for all three frameworks</summary>

Keep the imports and entries for the frameworks you use in `eslint.config.mjs`.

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

</details>

Class rules check complete tokens in strings, arrays, object keys and conditional branches. They follow `tv` imports from Tailwind Variants and skip partial classes like `mt-{size}`.

For an icon button whose only label is hidden, `icon-button-label` can replace `hidden` with `sr-only` while preserving `{label}` in Svelte and Astro or `{{ label }}` in Vue.

## Presets

| Preset        | Rules | What it checks                                           |
| ------------- | ----: | -------------------------------------------------------- |
| `recommended` |    47 | Accessibility, behavior and design system conventions.   |
| `strict`      |    69 | Everything in `recommended` plus 22 more checks.         |
| `opinionated` |     5 | Optional style rules to add to either preset.            |
| `all`         |    81 | Every rule, including checks that need project settings. |

In Oxlint, list presets in `extends`. In ESLint, spread their `.rules` objects into `rules`. Override individual rules by ID, such as `"outtrue/index-in-sync": "off"`.

## Configure your design system

Outtrue looks under `src/design-system` by default. If your components live elsewhere, set `primitives` relative to the nearest `package.json`. For example, a shadcn-svelte project might use this setting.

```json
{
  "settings": { "outtrue": { "primitives": "src/components/ui" } }
}
```

Run either linter with `--fix` to apply automatic fixes. For existing projects, [record an Oxlint baseline](OPTIONS.md#existing-codebases) to catch new violations. It excludes template findings.

## Rules

Each table shows the first preset that enables a rule. `text-contrast` reports warnings. Rules marked `options` need [project settings](OPTIONS.md#general-rules).

<details>
<summary>58 general rules covering accessibility, layout, typography, colors, UI, motion and code</summary>

## General rules

### Accessibility

| Rule                        | Reports                                                                                        | Preset      |
| --------------------------- | ---------------------------------------------------------------------------------------------- | ----------- |
| `aria-label-needs-role`     | `aria-label` or `aria-labelledby` on a `div` or `span` with no `role`.                         | recommended |
| `dialog-needs-name`         | A `role="dialog"` element or `<dialog>` with no accessible name.                               | recommended |
| `image-needs-name`          | An image or graphic role without an accessible name.                                           | recommended |
| `label-in-name`             | An `aria-label` on a button or link that leaves out its visible text.                          | recommended |
| `muted-autoplay`            | A video set to autoplay with both `muted` and `controls` off, including `muted={false}`.       | recommended |
| `no-dangling-label`         | A label whose `htmlFor` matches no ID in the file.                                             | recommended |
| `no-double-disabled`        | `disabled` and `aria-disabled` with the same value on one control.                             | recommended |
| `no-hidden-focusable`       | A control inside `aria-hidden` content that Tab still reaches.                                 | recommended |
| `no-hidden-live-region`     | A live region hidden with `hidden` or `invisible`, where `sr-only` belongs.                    | recommended |
| `no-link-in-button-part`    | A Base UI `Close` part rendered as a link.                                                     | recommended |
| `no-number-input-for-codes` | `type="number"` on a one-time code, card number, postcode or phone field.                      | recommended |
| `no-paste-block`            | An `onPaste` handler that only calls `preventDefault()`, alone or with `stopPropagation()`.    | recommended |
| `pausable-video`            | A `<video autoPlay loop>` with no `controls`, `ref`, `id` or handler that could pause it.      | recommended |
| `reveal-on-focus`           | A control revealed on hover that stays invisible on keyboard focus.                            | recommended |
| `visible-focus`             | A keyboard-focusable control with `outline-none` and no replacement focus style.               | recommended |
| `descriptive-link-text`     | A link whose whole text is `Click here`, `here`, `Learn more`, `Read more` or `More`.          | strict      |
| `input-autocomplete`        | An email, password or phone `input` with no `autoComplete`.                                    | strict      |
| `link-for-navigation`       | A button whose only action is navigation.                                                      | strict      |
| `min-hit-area`              | A button or link sized under 24px, such as `size-4`, with no padding and no `after:` hit area. | strict      |
| `no-redundant-aria-label`   | An `aria-label` that repeats the visible button, link or tab text.                             | strict      |
| `reduced-motion-scroll`     | Smooth scrolling that ignores reduced-motion preferences.                                      | strict      |
| `stable-live-region`        | A conditionally mounted status or polite live region.                                          | strict      |
| `no-disabled-submit`        | A submit button disabled until the form is valid, such as `disabled={!isValid}`.               | opinionated |

### Layout

| Rule                    | Reports                                                                | Preset      |
| ----------------------- | ---------------------------------------------------------------------- | ----------- |
| `minmax-fr-tracks`      | A bare `1fr` grid column that cannot shrink like `minmax(0,1fr)`.      | strict      |
| `no-squashed-icons`     | An icon or checkbox that can shrink beside growing text in a flex row. | strict      |
| `overlay-fits-viewport` | A centered fixed panel with no height limit or scrolling.              | strict      |
| `logical-properties`    | Physical directions such as `ml-4` where `ms-4` works.                 | opinionated |

### Typography

| Rule                         | Reports                                                                        | Preset      |
| ---------------------------- | ------------------------------------------------------------------------------ | ----------- |
| `antialiased-on-root`        | `antialiased` on anything but `<html>` or `<body>`.                            | recommended |
| `complete-truncation`        | Incomplete ellipsis, line clamping or flex text truncation.                    | recommended |
| `font-preload-crossorigin`   | A font preload `<link>` with no `crossOrigin`.                                 | recommended |
| `no-low-level-font-settings` | Low-level font settings with a dedicated property or utility.                  | strict      |
| `tabular-numbers`            | A formatted number in a timer or table cell without `tabular-nums`.            | strict      |
| `smart-punctuation`          | Straight quotes, three dots or hyphens used as dashes in copy.                 | opinionated |
| `text-wrap`                  | A heading without `text-balance` or a short description without `text-pretty`. | opinionated |

### Colors

| Rule                         | Reports                                                          | Preset      |
| ---------------------------- | ---------------------------------------------------------------- | ----------- |
| `dark-variant-matches-theme` | A `dark:` variant and dark theme tokens with different triggers. | recommended |
| `text-contrast`              | Low contrast in either theme. Uses APCA by default.              | recommended |

### UI

| Rule                       | Reports                                                                                          | Preset      |
| -------------------------- | ------------------------------------------------------------------------------------------------ | ----------- |
| `no-dead-variants`         | A variant the element can never match, such as `before:` on an `input` or `disabled:` on a link. | recommended |
| `concentric-border-radius` | Uneven insets or mismatched radii on nested rounded corners.                                     | strict      |
| `contain-overlay-scroll`   | A scrollable popup or fixed panel without `overscroll-contain`.                                  | strict      |
| `no-sticky-hover`          | Mouse hover state that can stick after a tap.                                                    | strict      |
| `sized-next-image`         | A `next/image` with `fill` and no `sizes`, or a `width` far above the size it renders at.        | strict      |

### Motion

| Rule                         | Reports                                                                                                        | Preset      |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------- |
| `inert-when-invisible`       | A Motion control that stays tabbable after fading to zero opacity.                                             | recommended |
| `lazy-motion-features`       | Layout, drag or pan features used with `domAnimation`.                                                         | recommended |
| `no-measure-on-animated`     | A `useMeasure` ref on the element whose height or width is set from that measurement.                          | recommended |
| `no-press-when-disabled`     | An unguarded `active:scale-*` effect on a control that can be disabled.                                        | recommended |
| `transition-covers-change`   | A transition that misses the changing property, such as `scale` in Tailwind 4.                                 | recommended |
| `unique-layout-id`           | One literal `layoutId` on every item a `map` renders.                                                          | recommended |
| `valid-transition-list`      | A `transition-[...]` or `will-change-[...]` list that writes no CSS, such as `transition-[transform, colors]`. | recommended |
| `no-theme-switch-transition` | A next-themes `ThemeProvider` without `disableTransitionOnChange`.                                             | strict      |
| `no-transition-all`          | A transition that targets every property.                                                                      | strict      |
| `origin-from-trigger`        | A Base UI or Radix popup that scales in with no `origin-*` class, or with `origin-center`.                     | strict      |
| `reduced-motion-guard`       | Motion animations that ignore reduced-motion preferences.                                                      | strict      |
| `touch-action-on-drag`       | An element that follows a drag and sets no `touch-action`.                                                     | strict      |

### Codebase

| Rule                   | Reports                                                                                                         | Preset      |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- | ----------- |
| `disable-needs-reason` | An `oxlint-disable` or `eslint-disable` comment with no `-- reason`.                                            | strict      |
| `no-comments`          | A comment that is not a lint, type or bundler directive. A run of `//` lines counts once.                       | opinionated |
| `dev-only-imports`     | A dev tool imported statically, or a dev-only route with no production guard.                                   | options     |
| `restricted-classes`   | A class or variant the project does not write, with its replacement, such as `hover:` for `hover-hover:hover:`. | options     |
| `scoped-imports`       | A module imported outside the files it is allowed in, such as a service-role database client.                   | options     |

</details>

<details>
<summary>23 design system rules covering tokens, primitives, imports and classes</summary>

## Design system rules

### Tokens

| Rule                   | Reports                                                                 | Preset      |
| ---------------------- | ----------------------------------------------------------------------- | ----------- |
| `no-raw-values`        | Hardcoded lengths or colors in classes, attributes and inline styles.   | recommended |
| `known-tokens`         | A color missing from the theme, such as `border-zin-500`.               | recommended |
| `no-inline-style`      | A fixed value in a `style` object.                                      | all         |
| `no-theme-overrides`   | A color set for one theme at the call site, such as `dark:bg-gray-900`. | all         |
| `semantic-tokens-only` | A raw palette class such as `text-gray-900` outside the design system.  | all         |

### Primitives

| Rule                      | Reports                                                                                                       | Preset      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------- |
| `layout-only-classname`   | A `className` or `class` that restyles a primitive instead of placing it.                                     | recommended |
| `classname-passthrough`   | A primitive that accepts `className` or `class` and never applies it.                                         | recommended |
| `closed-variants`         | A `variant` or `size` prop typed as any string.                                                               | recommended |
| `icon-button-label`       | An icon button with a missing, empty or hidden label.                                                         | recommended |
| `no-duplicate-primitives` | A component file named like a primitive, such as `billing/button.tsx`.                                        | recommended |
| `no-rebuilt-primitives`   | A raw `<button>`, `<input>`, `<label>`, `<kbd>` or `<hr>`, or a hand-built overlay, where a primitive exists. | recommended |
| `primitive-naming`        | A primitive named after a page or a variant, such as `pricing-card-pro`.                                      | recommended |
| `complete-composition`    | A composable component used without a required part.                                                          | recommended |
| `index-in-sync`           | Missing components, stale entries or missing descriptions in the component index.                             | recommended |
| `no-boolean-variants`     | A primitive prop such as `isPrimary` or `large` where a `variant` or `size` value belongs.                    | recommended |
| `no-deprecated`           | A component, prop or import path listed in your deprecation settings.                                         | recommended |

`complete-composition` needs a `parts` map and `no-deprecated` needs replacements in `components`, `props` or `imports`. Neither reports anything until you [configure it](OPTIONS.md).

If you don’t maintain a component index, set `"outtrue/index-in-sync": "off"` in `rules`. If props like `isPrimary` describe state in your project, adjust the `names` option or set `"outtrue/no-boolean-variants": "off"`.

### Imports

| Rule                       | Reports                                                                           | Preset      |
| -------------------------- | --------------------------------------------------------------------------------- | ----------- |
| `one-way-imports`          | A lower layer importing from a higher one.                                        | recommended |
| `wrapped-libraries`        | A library the design system wraps, such as Base UI or Radix, imported outside it. | recommended |
| `no-cross-surface-imports` | One part of the product importing a component from another.                       | all         |

### Classes

| Rule                    | Reports                                                                          | Preset      |
| ----------------------- | -------------------------------------------------------------------------------- | ----------- |
| `no-important`          | The `!` modifier.                                                                | recommended |
| `no-reach-in-selectors` | A class that styles the inside of a primitive, such as `[&_svg]:size-4`.         | recommended |
| `no-template-classname` | A `className` or `class` built with a template literal.                          | recommended |
| `prefer-shorthand`      | Verbose size, viewport height or z-index classes such as `w-4 h-4` for `size-4`. | recommended |

</details>

## Migrating from 0.8.x

<details>
<summary>Update plugin names, presets and baseline keys</summary>

- Import `outtrue` once and remove `outtrue/code`. Rename the `design-system/` rule prefix to `outtrue/` in configs, comments and baselines. Keep folder paths and bare baseline keys unchanged.
- Move `settings["design-system"]` to `settings.outtrue`.
- Replace `code-recommended`, `code-strict` and `code-all` with `recommended`, `strict` and `all`. These presets now include design system checks. Use `strict` on its own if you previously combined it with `recommended`.
- Replace `base` with `outtrue/no-raw-values`, `outtrue/layout-only-classname` and `outtrue/one-way-imports`.
- Rename `label-contains-text` to `label-in-name`. Remove `copy-terms`, `explicit-date-locale` and `no-typed-uppercase`. See the [changelog](CHANGELOG.md) for later changes.

</details>

<a href="https://interfaces.dev/?utm_source=outtrue">
  <img width="320" height="168" alt="interfaces.dev" src="https://ho1jr3x2dcwdu3t5.public.blob.vercel-storage.com/og-readme.png" />
</a>

Browse [rule examples in Interfaces](https://interfaces.dev/magazine/lint-rules).

## License

MIT
