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

The rules are written for React and Tailwind v4. The class rules read Tailwind class names in `className`, in a prop named like `iconClassName`, and in `class` as Solid, Preact and Qwik write it. `oxlint --fix` writes v4 names. The import, component and attribute rules work with any styling. Oxlint `>=1.92.0 <2` is supported.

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

## Rules

There are three configs. `base` has the three rules to start with, `recommended` adds twelve more and `all` turns on all twenty-three. Each table gives a rule's smallest config.

### Tokens

| Rule                   | Reports                                                                                                                                                                     | Config      |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `no-raw-values`        | Hardcoded lengths and colors in classes, attributes and inline styles, including a color in a `data-*` attribute and a value Tailwind names, such as `w-[50%]` for `w-1/2`. | base        |
| `known-tokens`         | A color the theme does not define: a step such as `bg-gray-150`, or a name such as `bg-red-background` or `border-zin-500`.                                                 | recommended |
| `no-inline-style`      | A fixed value in a `style` object.                                                                                                                                          | all         |
| `no-theme-overrides`   | A color set for one theme at the call site, such as `dark:bg-gray-900`.                                                                                                     | all         |
| `semantic-tokens-only` | A raw palette class such as `text-gray-900` outside the design system.                                                                                                      | all         |

### Primitives

| Rule                      | Reports                                                                                                                                                                  | Config      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| `layout-only-classname`   | A `className` or `class` that restyles a primitive instead of placing it.                                                                                                | base        |
| `classname-passthrough`   | A primitive that accepts `className` or `class` and never applies it.                                                                                                    | recommended |
| `closed-variants`         | A `variant` or `size` prop typed as any string.                                                                                                                          | recommended |
| `icon-button-label`       | An icon-only button with no `aria-label` or `title`, or an empty one, and a button whose text is hidden on small screens, such as `<span className="hidden lg:inline">`. | recommended |
| `no-duplicate-primitives` | A component file named like a primitive, such as `billing/button.tsx`.                                                                                                   | recommended |
| `no-rebuilt-primitives`   | A raw `<button>`, `<input>`, `<label>`, `<kbd>` or `<hr>`, or a hand-built overlay, where a primitive exists.                                                            | recommended |
| `primitive-naming`        | A primitive named after a page or a variant, such as `pricing-card-pro`.                                                                                                 | recommended |
| `complete-composition`    | A composable component used without a required part.                                                                                                                     | all         |
| `index-in-sync`           | A component missing from the index, an index line with no description, or a line whose file is gone.                                                                     | all         |
| `no-boolean-variants`     | A primitive prop such as `isPrimary` or `large` where a `variant` or `size` value belongs.                                                                               | all         |
| `no-deprecated`           | A deprecated component, prop or import path.                                                                                                                             | all         |

### Imports

| Rule                       | Reports                                                                           | Config      |
| -------------------------- | --------------------------------------------------------------------------------- | ----------- |
| `one-way-imports`          | An import from a level above.                                                     | base        |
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

## Rules outside the design system

A second plugin, `outtrue`, holds eighty-five rules for accessibility, layout, copy, type, color, UI, motion and the codebase itself. It is loaded from `outtrue/code` and its rules are `outtrue/<rule>`, so you turn it on separately from the design-system rules, or on its own:

```json
{
  "extends": [
    "./node_modules/outtrue/configs/recommended.json",
    "./node_modules/outtrue/configs/code-recommended.json"
  ]
}
```

| Preset             | Turns on                                                                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `code-recommended` | Code that is broken, does nothing or fails WCAG 2.2 at level A or AA, such as `dialog-needs-name`. Safe on a codebase that has never seen these rules.                               |
| `code-strict`      | Everything in `code-recommended`, and the practices that have one exact fix and rare exceptions, such as `min-hit-area`. On an existing codebase, run `--fix` and record a baseline. |
| `code-opinionated` | House style that reasonable teams disagree on, such as `no-comments`. Extend it beside either preset above.                                                                          |
| `code-all`         | Every rule, including the ones that report nothing until they are given the project's names.                                                                                         |

To pick single rules, register the plugin and name them:

```json
{
  "jsPlugins": [{ "name": "outtrue", "specifier": "outtrue/code" }],
  "rules": { "outtrue/no-comments": "error" }
}
```

Each table gives a rule's smallest preset. `options` marks a rule that reports nothing until it is given the project's names, which go in [OPTIONS.md](OPTIONS.md#the-outtrue-plugin).

### Accessibility

| Rule                        | Reports                                                                                                                                                                           | Preset      |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `aria-label-needs-role`     | `aria-label` or `aria-labelledby` on a `div` or `span` with no `role`.                                                                                                            | recommended |
| `dialog-needs-name`         | A `role="dialog"` element or `<dialog>` with no accessible name.                                                                                                                  | recommended |
| `image-needs-name`          | An element with `role="img"` or `role="graphics-symbol"`, such as an `svg`, that has no accessible name.                                                                          | recommended |
| `label-in-name`             | An `aria-label` on a button or link that leaves out its visible text.                                                                                                             | recommended |
| `muted-autoplay`            | `<video autoPlay>` with no `muted` or `controls`.                                                                                                                                 | recommended |
| `no-dangling-label`         | A label whose `htmlFor` matches no id in its file, such as `<Label htmlFor="radius-x">` beside `<Input id="radius">`.                                                             | recommended |
| `no-double-disabled`        | `disabled` and `aria-disabled` with the same value on one control.                                                                                                                | recommended |
| `no-hidden-focusable`       | `aria-hidden` on an element that holds a control Tab still reaches, such as `<div aria-hidden><Switch /></div>`.                                                                  | recommended |
| `no-hidden-live-region`     | A live region hidden with `hidden` or `invisible`, where `sr-only` belongs.                                                                                                       | recommended |
| `no-link-in-button-part`    | A Base UI `Close` part rendered as a link.                                                                                                                                        | recommended |
| `no-number-input-for-codes` | `type="number"` on a one-time code, card number, postcode or phone field.                                                                                                         | recommended |
| `no-paste-block`            | An `onPaste` handler that only calls `preventDefault()`.                                                                                                                          | recommended |
| `no-zoom-lock`              | `maximumScale: 1` or `userScalable: false` in a viewport.                                                                                                                         | recommended |
| `pausable-video`            | A `<video autoPlay loop>` with no `controls`, `ref`, `id` or handler that could pause it.                                                                                         | recommended |
| `reveal-on-focus`           | A control, or an element holding one, hidden with `opacity-0` until hover, such as `group-hover:opacity-100`, with no class that shows it on focus.                               | recommended |
| `visible-focus`             | `outline-none` on a control Tab reaches with no other focus style in its place. On Tailwind 4 an outline width alone, such as `focus-visible:outline-2`, draws nothing beside it. | recommended |
| `descriptive-link-text`     | A link whose whole text is `Click here`, `here`, `Learn more`, `Read more` or `More`.                                                                                             | strict      |
| `forced-colors-focus`       | `outline-none` beside a focus style that forced-colors mode erases, such as `focus-visible:ring-2`, where `outline-hidden` keeps a ring in a Windows contrast theme.              | strict      |
| `input-autocomplete`        | An email, password or phone `input` with no `autoComplete`.                                                                                                                       | strict      |
| `link-for-navigation`       | A button whose `onClick` only navigates, such as `() => router.push("/settings")`, where a link belongs.                                                                          | strict      |
| `min-hit-area`              | A button or link sized under 24px, such as `size-4`, with no padding and no `after:` hit area.                                                                                    | strict      |
| `no-disabled-submit`        | A submit button disabled until the form is valid, such as `disabled={!isValid}`.                                                                                                  | strict      |
| `no-redundant-aria-label`   | An `aria-label` that repeats the text its button, link or tab already shows, such as `<button aria-label="Save">Save</button>`.                                                   | strict      |
| `reduced-motion-scroll`     | `behavior: "smooth"` in `scrollTo` or `scrollIntoView` with no reduced-motion check around it, and `scroll-smooth` without `motion-safe:`.                                        | strict      |
| `stable-live-region`        | A `role="status"` or `aria-live="polite"` region rendered by a condition, such as `{message && <div role="status">}`.                                                             | strict      |
| `toast-duration`            | A sonner toast that closes on a timer while it holds an action, such as an Undo, or that shows for under 5 seconds.                                                               | strict      |

### Layout

| Rule                    | Reports                                                                                                                                                  | Preset      |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `minmax-fr-tracks`      | A bare `1fr` track in `grid-cols-[...]` or a `gridTemplateColumns` style, which grows to fit a long word where `minmax(0,1fr)` lets it shrink.           | strict      |
| `no-squashed-icons`     | An icon, `svg`, dot or checkbox without `shrink-0` in a one-line flex row beside text that can grow and squash it.                                       | strict      |
| `no-w-screen`           | `w-screen` on an element that is not fixed, capped or clipped.                                                                                           | strict      |
| `overlay-fits-viewport` | A `fixed` panel centered with `top-1/2 -translate-y-1/2` or by a `fixed inset-0` wrapper, with no height cap and no scroll, so a tall dialog is cut off. | strict      |
| `logical-properties`    | A class that names a physical side, such as `ml-4` or `text-left`. `oxlint --fix` writes `ms-4` and `text-start`.                                        | opinionated |

### Writing

| Rule                        | Reports                                                                                                                                      | Preset      |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `confirmation-names-action` | A bare "Are you sure?" and an alert dialog button labelled `Continue`, `OK`, `Yes` or `No`.                                                  | strict      |
| `consistent-button-case`    | A button label in title case among buttons in sentence case, or the reverse, such as `Edit Profile` beside `Save changes`.                   | strict      |
| `explicit-locale`           | A date or number formatted in the locale of whatever runs it, such as `toLocaleDateString()` with no arguments or `new Intl.NumberFormat()`. | strict      |
| `no-successfully`           | "successfully" in a message that already says what happened, such as `Folder created successfully`. `oxlint --fix` deletes it.               | strict      |
| `no-hand-built-plurals`     | A plural picked by comparing a count with 1 and shown as copy, such as `{count === 1 ? "file" : "files"}`.                                   | opinionated |
| `no-please`                 | "Please" opening a routine instruction, such as `Please enter your email`. `oxlint --fix` drops it.                                          | opinionated |
| `placeholder-shows-example` | A placeholder that gives an instruction instead of an example value, such as `placeholder="Enter your email"`.                               | opinionated |
| `plain-error-copy`          | "Oops" in copy, and an error toast that ends in "!" or says only `Something went wrong`.                                                     | opinionated |
| `copy-terms`                | A word or character the project's copy does not use, such as an em dash or a misspelt product name.                                          | options     |

### Typography

| Rule                         | Reports                                                                                                                                                                    | Preset      |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `complete-truncation`        | `text-ellipsis` without `overflow-hidden` and `whitespace-nowrap`, `WebkitLineClamp` without `display: -webkit-box`, and `truncate` text in a flex item with no `min-w-0`. | recommended |
| `font-preload-crossorigin`   | A font preload `<link>` with no `crossOrigin`.                                                                                                                             | recommended |
| `input-16px-on-mobile`       | An `input`, `textarea` or `select` under 16px on small screens, such as `text-sm`, which makes iOS Safari zoom the page.                                                   | recommended |
| `antialiased-on-root`        | `antialiased` on anything but `<html>` or `<body>`.                                                                                                                        | strict      |
| `heading-size-order`         | A heading larger than a higher-level heading in the same component, such as `<h3 className="text-lg">` beside `<h2 className="text-sm">`.                                  | strict      |
| `no-light-small-text`        | A weight under 400 on text under 18px, such as `text-xs font-light`.                                                                                                       | strict      |
| `no-low-level-font-settings` | `font-feature-settings` or `font-variation-settings` for a feature with its own property, such as `"tnum"` for `tabular-nums`.                                             | strict      |
| `no-typed-uppercase`         | Copy typed in capitals, where the `uppercase` class belongs.                                                                                                               | strict      |
| `tabular-numbers`            | A number from `toFixed()`, `toLocaleString()` or `padStart()` shown without `tabular-nums`.                                                                                | strict      |
| `woff2-fonts`                | A `.ttf`, `.otf` or `.woff` file loaded with `next/font/local`.                                                                                                            | strict      |
| `smart-punctuation`          | `...`, straight quotes and apostrophes, a hyphen in a range such as `5-7` and `--` in copy. `oxlint --fix` writes `…`, `’`, `“ ”`, `–` and `—`.                            | opinionated |
| `text-wrap`                  | A heading without `text-balance` or a paragraph without `text-pretty`.                                                                                                     | opinionated |
| `uppercase-tracking`         | `uppercase` on text of 14px or less with no letter spacing, such as `text-xs uppercase`.                                                                                   | opinionated |

### Colors

| Rule                         | Reports                                                                                                                                                                     | Preset      |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `dark-variant-matches-theme` | A `dark:` class when `@custom-variant dark` and the theme's dark color tokens switch on different things, such as a `.dark` class over tokens under `prefers-color-scheme`. | recommended |
| `text-contrast`              | Text and background colors on one element that measure under 4.5:1, or 3:1 for large text, in the light or dark theme, such as `bg-red-500 text-white` at 3.82:1.           | recommended |

### UI

| Rule                     | Reports                                                                                                                                        | Preset      |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `no-dead-variants`       | A variant the element can never match, such as `before:` on an `input` or `disabled:` on a link.                                               | recommended |
| `concentric-radius`      | A rounded element inside a padded, rounded one whose radius is not the outer radius less the padding, when the padding is 8px or less.         | strict      |
| `contain-overlay-scroll` | A menu, select, popover or fixed panel that scrolls with no `overscroll-contain`, such as `<Menu.Popup className="max-h-80 overflow-y-auto">`. | strict      |
| `no-sticky-hover`        | A state set to `true` in `onMouseEnter` and `false` in `onMouseLeave`, such as `setIsHovered(true)`, which a tap on a touch screen leaves on.  | strict      |
| `sized-next-image`       | A `next/image` with `fill` and no `sizes`, or a `width` far above the size it renders at.                                                      | strict      |

### Motion

| Rule                         | Reports                                                                                                                                                                                                                 | Preset      |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `inert-when-invisible`       | A Motion button, field or link whose `animate` fades it to `opacity: 0` while it stays in the tab order, with no `inert`.                                                                                               | recommended |
| `keyed-presence-children`    | A ternary inside `AnimatePresence` whose branches share a `key` or have none, or a Motion element with `exit` that always renders inside it, so its exit never plays.                                                   | recommended |
| `lazy-motion-features`       | `layout`, `layoutId`, `drag` or a pan handler such as `onPan` on an `m` element where `LazyMotion` loads `domAnimation`.                                                                                                | recommended |
| `no-measure-on-animated`     | A `useMeasure` ref on the element whose height or width is set from that measurement.                                                                                                                                   | recommended |
| `no-press-when-disabled`     | An `active:scale-*` press on a `button` or a Base UI or Radix part that can be disabled, with no `not-disabled:` or `not-data-disabled:` guard.                                                                         | recommended |
| `transition-covers-change`   | `transition-[transform]` beside `hover:scale-105`, which Tailwind 4 writes as its own property.                                                                                                                         | recommended |
| `unique-layout-id`           | One literal `layoutId` on every item a `map` renders.                                                                                                                                                                   | recommended |
| `valid-transition-list`      | A `transition-[...]` or `will-change-[...]` list that writes no CSS, such as `transition-[transform, colors]`.                                                                                                          | recommended |
| `while-drag-needs-drag`      | `whileDrag` on an element with no `drag`.                                                                                                                                                                               | recommended |
| `no-layout-animation`        | A `transition-[...]` list or Motion target that animates a size, position, margin or padding, such as `transition-[width]` beside `data-closed:w-0`, and `will-change` on `all` or on a property that never composites. | strict      |
| `no-layout-id-enter-exit`    | `initial` or `exit` on an element with `layoutId`.                                                                                                                                                                      | strict      |
| `no-theme-switch-transition` | A next-themes `ThemeProvider` without `disableTransitionOnChange`.                                                                                                                                                      | strict      |
| `no-transition-all`          | `transition-all` or a style `transition: "all …"`, with the class or property that covers what changes.                                                                                                                 | strict      |
| `origin-from-trigger`        | A Base UI or Radix popup that scales in with no `origin-*` class, or with `origin-center`.                                                                                                                              | strict      |
| `reduced-motion-guard`       | A Motion element that moves, scales, blurs or animates `layout` in a project with no `<MotionConfig reducedMotion="user">`, and a `transform` string that changes, which `MotionConfig` leaves running.                 | strict      |
| `touch-action-on-drag`       | An element that follows a drag and sets no `touch-action`.                                                                                                                                                              | strict      |
| `cross-fade-will-change`     | An icon swapped inside `AnimatePresence` without `will-change-transform`.                                                                                                                                               | opinionated |
| `no-spring-bounce`           | A Motion spring that overshoots its target, such as `bounce: 0.3`, a bare `type: "spring"` or `{ stiffness: 400, damping: 10 }`.                                                                                        | opinionated |
| `presence-initial-false`     | An `AnimatePresence` that swaps keyed Motion elements without `initial={false}`, so the first one animates in on every mount.                                                                                           | opinionated |
| `spring-tokens`              | `type: "spring"` written inline instead of imported from the motion tokens.                                                                                                                                             | options     |

### Codebase

| Rule                   | Reports                                                                                                         | Preset      |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- | ----------- |
| `disable-needs-reason` | An `oxlint-disable` or `eslint-disable` comment with no `-- reason`.                                            | strict      |
| `no-comments`          | A comment that is not a lint, type or bundler directive. A run of `//` lines counts once.                       | opinionated |
| `dev-only-imports`     | A dev tool imported statically, or a dev-only route with no production guard.                                   | options     |
| `restricted-classes`   | A class or variant the project does not write, with its replacement, such as `hover:` for `hover-hover:hover:`. | options     |
| `scoped-imports`       | A module imported outside the files it is allowed in, such as a service-role database client.                   | options     |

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

The second plugin is the default export of `outtrue/code`. Register it as `outtrue` and take `rules` from its `configs.recommended`, `configs.strict`, `configs.opinionated` or `configs.all`:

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
