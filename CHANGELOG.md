# Changelog

## Unreleased

JSX text and attributes written with `&Tab;`, `&NewLine;` or an ASCII punctuation reference such as `&sol;` now read as the character the reference writes, the same under Oxlint and ESLint, so a link that reads "Read more" is reported however its space is written. A numeric reference that names no character, such as `&#0;`, reads as the replacement character.

## 1.2.0

`recommended` now checks for enlarged hit areas that overlap, clipped focus indicators and decorations that intercept clicks with `no-overlapping-hit-areas`, `no-clipped-focus` and `no-blocking-decoration`. `strict` adds `stable-button-width`, `selectable-content` and `icon-current-color`.

`text-contrast` now warns below 30 Lc by default. `strict` and `all` keep the size and weight checks at rest and treat short links styled as buttons like buttons. The rule also checks hover, focus and press states and keeps light labels light in its suggestions. Explicit WCAG levels keep their existing ratios.

`concentric-border-radius` now checks padding up to 16px instead of 8px. It still reports uneven space around a child only up to 8px.

## 1.1.1

`text-wrap` and `tabular-numbers` now read the stylesheets a project stylesheet imports, such as base styles from a shared UI package in a monorepo, so they no longer report headings, paragraphs or numbers those styles already settle. An import for `reference` still doesn't count.

## 1.1.0

`logical-properties`, `smart-punctuation` and `text-wrap` move from `opinionated` to `recommended` and `strict`. Both presets now report these as errors. Review changes to punctuation and directional classes when running `--fix`.

ESLint now checks Svelte and Vue templates and Astro `class:list` with the project's framework parser. Class, primitive, composition and accessibility checks share the existing Outtrue rule IDs. Oxlint continues to check script code in these files.

Class rules now read configurations passed to `tv` imported from Tailwind Variants, including aliases, and literal keys in Solid 1 `classList` objects on host elements.

## 1.0.0

### Breaking changes

`recommended` and `strict` now include all eleven primitive rules. `index-in-sync` reports a missing component index and `no-boolean-variants` checks props such as `isPrimary` and `large`. Turn either rule off if your project doesn’t follow that convention.

`complete-composition` and `no-deprecated` also join both presets. Configure `parts` to check required children and provide replacement names or paths to flag deprecated APIs.

Outtrue no longer ships `outtrue/cross-fade-will-change`. Remove it from configs, disable comments and baselines.

## 0.11.0

### Breaking changes

Rename `outtrue/concentric-radius` to `outtrue/concentric-border-radius` in configs, disable comments and baseline keys. Its behavior and options are unchanged.

Outtrue no longer ships these ten rules. Remove their IDs from configs, disable comments and baselines.

| Smallest previous preset | Removed rules |
| --- | --- |
| `recommended` | `outtrue/input-16px-on-mobile`, `outtrue/keyed-presence-children`, `outtrue/no-zoom-lock`, `outtrue/while-drag-needs-drag` |
| `strict` | `outtrue/no-layout-animation`, `outtrue/no-layout-id-enter-exit`, `outtrue/no-w-screen`, `outtrue/woff2-fonts` |
| `opinionated` | `outtrue/uppercase-tracking` |
| `all` | `outtrue/spring-tokens` |

## 0.10.0

`no-deprecated` only rewrites imports listed in your configuration. An import named `constructor` no longer crashes ESLint or gets rewritten by Oxlint.

Class rules now read helper calls inside `className` and `class` callbacks. They leave conditions, disabled keys, unrelated object members and incomplete template tokens alone.

`muted-autoplay` now reports `muted={false}` when autoplay is on and controls are off. It skips disabled or uncertain autoplay. `no-disabled-submit` and `no-paste-block` skip props that a later spread could override.

## 0.9.3

`visible-focus` now allows text inputs and textareas with `bg-transparent` to omit their inner outline. It still checks fields with another background utility or an inline background.

## 0.9.2

`no-layout-animation` now allows width and inline size in CSS transitions and Motion targets. It still flags min/max constraints and ineffective `will-change` hints.

## 0.9.1

`text-contrast` now uses APCA by default. It considers text size, weight and whether the text is a short control label. Set `level` to `"AA"` to keep the previous WCAG check. Explicit `"AAA"` checks are unchanged.

## 0.9.0

### Breaking change

Outtrue now exports one plugin from `outtrue`. Use `outtrue/` for all rule IDs and `settings.outtrue` for shared options. The 15 design-system checks in `recommended` now run alongside 32 general checks. Rules that need primitives skip missing default folders and still report invalid configured paths. `strict` includes all 47 recommended checks. The `outtrue/code` entry point, `base` and `code-*` presets have been removed. See the [migration guide](README.md#migrating-from-08x) for replacements, disable comments and baseline keys.

### Presets

- `outtrue/antialiased-on-root` joins `recommended` and remains in `strict` and `all`. `outtrue/no-disabled-submit` joins `opinionated` from `all`.

- `configs/strict.json` and `configs.strict` now hold every rule of `recommended` as well, so extend one of them, not both.
- The new `configs/opinionated.json` and `configs.opinionated` hold house style that reasonable teams disagree on. Extend it beside `recommended` or `strict`. `outtrue/no-comments`, `outtrue/text-wrap`, `outtrue/cross-fade-will-change` and `outtrue/smart-punctuation` move there from `all`, and `outtrue/logical-properties` from `strict`.
- `outtrue/input-16px-on-mobile` moves from `strict` to `recommended`, and `outtrue/label-in-name` and `outtrue/transition-covers-change` join it from `all`. `outtrue/no-transition-all` moves from `recommended` to `strict`.
- `strict` gains `outtrue/concentric-radius`, `outtrue/disable-needs-reason`, `outtrue/no-layout-id-enter-exit`, `outtrue/no-low-level-font-settings`, `outtrue/no-theme-switch-transition`, `outtrue/no-w-screen`, `outtrue/origin-from-trigger`, `outtrue/sized-next-image`, `outtrue/tabular-numbers`, `outtrue/touch-action-on-drag` and `outtrue/woff2-fonts`, which were only in `all`.
- `outtrue/dev-only-imports`, `outtrue/restricted-classes`, `outtrue/scoped-imports` and `outtrue/spring-tokens` stay in `all` alone, since they report nothing until they are given the project's names.
- `configs/all.json` turns on the new `slots` option of `layout-only-classname`.

### Removed

- Remove `outtrue/copy-terms`, `outtrue/explicit-date-locale` and `outtrue/no-typed-uppercase` from configs, disable comments and baselines.

### Renamed

- `outtrue/label-contains-text` is now `outtrue/label-in-name`. Write the new name in a config's `rules`, in a disable comment such as `// oxlint-disable-next-line outtrue/label-in-name -- the label adds the shortcut`, and in the keys of a baseline file, or write the baseline again with `outtrue-baseline`. `withBaseline` skips a key whose rule is not configured, so under the old key the renamed rule's existing violations fail.

### New rules

- Accessibility, in `recommended`: `outtrue/visible-focus` for `outline-none` on a control with no other focus style, `outtrue/no-dangling-label` for a label whose `htmlFor` matches no id in its file, `outtrue/pausable-video` for a `<video autoPlay loop>` nothing can pause, `outtrue/image-needs-name` for an `svg` or other image role with no accessible name, `outtrue/no-hidden-focusable` for `aria-hidden` around a control Tab still reaches and `outtrue/reveal-on-focus` for a control shown on hover but never on focus. In `strict`: `outtrue/link-for-navigation` for a button whose `onClick` only navigates, `outtrue/no-redundant-aria-label` for an `aria-label` that repeats the visible text and `outtrue/reduced-motion-scroll` for smooth scrolling with no reduced-motion check.
- Layout, in `strict`: `outtrue/overlay-fits-viewport` for a centered `fixed` panel with no height cap and no scroll, `outtrue/no-squashed-icons` for an icon without `shrink-0` beside text that can grow, and `outtrue/minmax-fr-tracks` for a bare `1fr` track that grows to fit a long word.
- Typography: `outtrue/uppercase-tracking` for small `uppercase` text with no letter spacing, in `opinionated`.
- Colors, in `recommended`: `outtrue/text-contrast` warns when text and background colors on one element fall below 4.5:1, or 3:1 for large text, in the light or dark theme. It remains a warning in `strict` and `all`. `outtrue/dark-variant-matches-theme` reports a `dark:` class when `@custom-variant dark` and the theme's dark color tokens switch on different things.
- UI, in `strict`: `outtrue/contain-overlay-scroll` for a menu, popover or fixed panel that scrolls with no `overscroll-contain`, and `outtrue/no-sticky-hover` for a hover state set in `onMouseEnter` that a tap on a touch screen leaves on.
- Motion: `outtrue/no-press-when-disabled` for an `active:scale-*` press that still plays on a disabled control and `outtrue/inert-when-invisible` for a Motion control faded to `opacity: 0` that stays in the tab order, in `recommended`. `outtrue/reduced-motion-guard` for Motion movement in a project with no `<MotionConfig reducedMotion="user">` and `outtrue/no-layout-animation` for a transition or Motion target that animates a size, position, margin or padding, in `strict`.

### Changes

- `outtrue/tabular-numbers` now checks timers and table cells by default. Set `standalone: true` to include single formatted values.
- `outtrue/no-squashed-icons` leaves formatted counters and unknown function results alone. `outtrue/no-double-disabled` skips attributes a spread may override. `outtrue/woff2-fonts` ignores shadowed font loaders.
- `prefer-shorthand` skips custom dimension pairs without a known size utility and no longer describes relative dimensions as a square.

- `outtrue/visible-focus` also checks text inputs and textareas for a removed outline with no replacement.
- `outtrue/minmax-fr-tracks` skips grids without evidence of text that can widen a flexible column, including grids of color swatches.
- `outtrue/text-wrap` leaves long paragraphs and prose containers alone.

- `text-contrast` follows CVA defaults and skips unreachable branches, hidden text and children that set their own colors. Circular `@apply` references no longer crash the linter. Both linters read JSX entities in class strings the same way.
- Autofixes leave JavaScript expressions inside grid templates, addresses in copy and conditions that would run twice. A repeated field gets advice to use a unique id. `prefer-shorthand` checks the Tailwind version before writing `size-*` or a numeric z-index.
- Motion rules check imports and local bindings before treating a component as Motion. Typography rules no longer combine mutually exclusive classes.

- `outtrue/aria-label-needs-role` leaves a `div` or `span` whose label is already read into a name, inside a button, link, label, heading, table cell or a component named like one, and one that can take focus, has `aria-hidden` or an empty label, or that a part renders through `render` or `asChild`. It reads Motion's `m.div` and `motion.span`, and names the fix that fits the element instead of `role="group"` every time: `role="img"` with no text, a `<button>` when it handles clicks, or moving the label into its text.
- `outtrue/descriptive-link-text` reads past icon children, so `<a href="/docs">Learn more <ArrowRight /></a>` is reported, and also reports a component with an `href` and a part rendered with `render={<a />}`. It leaves a link with `aria-hidden`, takes an `icons` option and names the destination in its example from the link's path.
- `outtrue/dialog-needs-name` reads Motion's `<m.div role="dialog">` and `<motion.dialog>`, and leaves a dialog that a part renders through `render` or `asChild`, such as `<Dialog.Popup render={<div role="dialog" />} />`, which takes its name from the part's title.
- `outtrue/input-autocomplete` leaves a field that is always `readOnly`, `disabled` or `hidden`, and one inside a `<form>`, `<Form>` or `<Form.Root>` with `autoComplete="off"`. Its message names `autoComplete="off"` for a field that asks for someone else's address or number, such as an invite.
- `outtrue/label-in-name` ignores spaces and accents, so `aria-label="Log in"` on `Login` is left, and reads Motion's `m.button` and `motion.a`. It leaves an empty `aria-label`, one beside `aria-labelledby` and an element with spread props.
- `outtrue/min-hit-area` leaves a target extended through `[&::after]:` or an `absolute` child with a negative inset, and one sized to nothing such as `size-0`. The classes it names are ones the project's Tailwind has, such as `after:-translate-x-1/2 after:-translate-y-1/2` before Tailwind 4, it leaves `relative` out for a target that is already positioned, and it asks to shrink the `::after` where it would overlap another target.
- `outtrue/muted-autoplay` leaves `<video autoPlay controls>`, which the person can start themselves, reads Solid's `autoplay`, and asks only for `muted` when the video already has `playsInline`.
- `outtrue/no-disabled-submit` leaves `disabled={!isDirty}`, which keeps a save button off until something changes, and a destructive confirmation such as `intent="danger"`, `tone="critical"` or `variant="destructive"`. In a longer condition it names only the check that waits for a valid form, such as `!isValid`.
- `outtrue/no-double-disabled` reads `aria-disabled={busy || undefined}` and `aria-disabled={busy ? "true" : undefined}` beside `disabled={busy}`, and Motion's `m.button`, and leaves a pair where either value is `"false"`, `null` or `undefined`. Its message says how to keep the control focusable, and asks a `<fieldset>` only to remove `aria-disabled`.
- `outtrue/no-hidden-live-region` reports `hidden md:visible`, `invisible md:block` and `hidden={true}`, which stay hidden, and leaves a region a variant shows again, such as `hidden md:block`, `aria-live="off"` and a `style` that sets display or visibility. It asks to replace `hidden` with `sr-only` rather than add it.
- `outtrue/no-link-in-button-part` reads a function `render`, such as `render={(props) => <a {...props} href="/docs" />}`, and leaves an `<a>` with no `href`. Its message says the element is both a link and a button.
- `outtrue/no-number-input-for-codes` reads a token after a section, such as `autoComplete="shipping postal-code"`, and Solid's `autocomplete`. Its message asks for `type="tel"` on a phone field, and only for `type="text"` on a field that already sets `inputMode`.
- `outtrue/no-paste-block` leaves an `onPaste` that cancels the paste when its own `onPasteCapture` or an element around it reads the clipboard, as in a one-time code split across boxes, and every `onPaste` in a file that listens for `"paste"` itself, such as `document.addEventListener("paste", read)`.
- `outtrue/no-zoom-lock` reads `user-scalable=false` or `0` and a viewport written in capitals, and names `maximum-scale` and `user-scalable=no` in one report when a meta tag has both. It quotes the value as written, such as `maximumScale: 1.0`, and says how far a scale under 2 still zooms.
- `outtrue/stable-live-region` reads Motion's `m.div` and `motion.div`, so `{toast && <m.div role="status">}` is reported, and leaves a region inside another live region and a chain of ternaries whose branches render the same region with the same `key`. It reports branches with different keys and a `&&` around such a ternary, which mount the region again.
- `outtrue/logical-properties` leaves a side chosen on purpose: a pair that sets both sides alike such as `pl-4 pr-4`, mirrored twins such as corner marks, a variant that names a side such as `data-[side=left]:`, a side picked by a condition such as `isRtl`, an inset that moves sideways, anything under a literal `dir`, and an email template. Its fix writes `start-*` and `end-*` below Tailwind 4.2 and `inset-s-*` and `inset-e-*` from 4.2, and it stays quiet on a class whose logical form the installed Tailwind lacks, such as `text-left` below 3.1. It no longer reports the part of a class that a template literal splits, such as `left-[` in `left-[${x}px]`.
- `outtrue/no-w-screen` checks only HTML elements, and leaves `w-screen` that a breakpoint replaces, such as `w-screen sm:w-auto`, one whose `style` sets its width or position, and one inside a fixed or scrolling element, a component, a `<dialog>`, a `popover` or an element with `contain-paint`. It names the class as written, so `w-screen!` gets `w-full!`, and `min-w-screen` gets `min-w-full`.
- `outtrue/antialiased-on-root` leaves the `Html` of `next/document`, the `Html` and `Body` of React Email, a component placed directly inside `<html>` such as `<Body className="antialiased">`, a file that also writes `subpixel-antialiased` or sets font smoothing in a `style`, and test files.
- `outtrue/complete-truncation` also reports the flex item around `truncate` or `break-words` text that has no `min-w-0`, which lets the text overflow the row, and `--fix` adds `min-w-0` there. It accepts any overflow but `visible` for `text-ellipsis`, and an arbitrary class or `style` key for the overflow and the wrap, such as `[white-space:nowrap]`, and names the three style properties when `WebkitLineClamp` is not a number.
- `outtrue/font-preload-crossorigin` accepts a lowercase `crossorigin`, which Solid writes, and leaves test files and fixtures.
- `outtrue/input-16px-on-mobile` reads the `--text-*` sizes in the theme's `@theme` blocks, from its new `theme` option or the shared setting, so it reports a field in a theme size under 16px, such as `text-13`, and names the theme's 16px size when `text-base` is smaller. It leaves a field that is always `disabled` or `readOnly`, one whose `style` sets the font size, and one that small screens never show, such as `max-sm:hidden`. The classes it names keep a line height, as in `text-base/6 sm:text-sm/6`, and the `!` of an important size, and it says to write `text-base` in place of the small size when the field already has a `sm:` size.
- `outtrue/no-low-level-font-settings` keeps the variant and `!` of the class it reports, so `md:![font-feature-settings:'tnum']` says to write `md:!tabular-nums`, and names the style property in a `style` or Motion object, such as `fontVariantNumeric: "slashed-zero"`. It leaves a feature turned off with `0` or `off`, the settings of a `fontFamily` entry in a Tailwind 3 config and test files, and names `[font-stretch:110%]` for `"wdth"` on Tailwind 3.
- `outtrue/smart-punctuation` reports a hyphen in a numeric range, such as `5-7`, and two hyphens written for a dash, and `--fix` writes `–` and `—`. It reads the messages of `toast` calls, which its new `calls` option lists, and its new `terms` option takes a map of punctuation replacements, so the fix never writes a mark the project bans. It leaves text in an element named for code or set in `whitespace-pre`, text between backticks, straight quotes in monospaced text and the geresh and gershayim of Hebrew, such as `צ'אט`.
- `outtrue/tabular-numbers` leaves a number whose digits a project stylesheet already sets, such as `td { font-variant-numeric: tabular-nums }`, a number in `code`, `kbd`, `pre`, `samp` or `title`, a figure in a sentence of more than three words, a date that `toLocaleString()` writes in words such as `{ month: "long" }`, an `ImageResponse` file and test files. It accepts digits set another way on the element or one above it, such as `proportional-nums` or a `style` with `fontVariantNumeric`, reads `font-features-['tnum']` as tabular digits, and reports an element once however many numbers it shows.
- `outtrue/text-wrap` counts the words inside nested elements, across `<br />` lines and in strings in braces, and takes the longer string of a condition, so `Create <span>T3</span> App` and `{saved ? "Saved" : "Save"}` are left as short text. It also leaves a heading or paragraph whose wrap a project stylesheet sets, such as `h1, h2 { text-wrap: balance }`, one whose `style` sets it, one inside an element that does not wrap, an element that holds only an icon or an image, an `ImageResponse` file and test files.
- `outtrue/woff2-fonts` also reports a `.woff` file loaded with `next/font/local`, which writes one `@font-face` per file, so a `.woff` there is never a fallback. It leaves test files and fixtures.
- `outtrue/concentric-radius` now checks the first child of a flex or grid container when its position is known. It reads per-side padding and accounts for centering with fixed heights. For a sized child with uneven insets, it suggests padding that aligns the two edges.
- `outtrue/concentric-radius` reads a theme radius written from `--radius`, such as `calc(var(--radius) - 2px)` in a shadcn/ui theme, reads bare `rounded` as `--radius`, and rounds radii to a thousandth of a pixel. In a Tailwind 3 project, known from a `tailwind.config.*`, `@tailwind` or the installed version, it compares only arbitrary radii such as `rounded-[10px]`, since Tailwind 3's scale lives in its config. A radius or `--spacing` that a class sets, or that the theme sets to two values, is left as unknown instead of read as the last one written, and a value in a CSS comment is ignored.
- `outtrue/no-dead-variants` leaves a variant that styles another element, such as `*:disabled:` on a link or `[&+label]:before:` on an input, and an input whose `type` is not a literal. Its message says the element renders no `::before` or `::after`, instead of calling `<select>` and `<textarea>` replaced elements.
- `outtrue/sized-next-image` leaves an image Next serves unchanged, such as an imported `.svg` or a `data:` URL, every image of an app whose `next.config` sets `images.unoptimized`, and an image whose `style` sets its size. It counts the part a fixed box crops away, so `size-12` on a 400 by 225 photo asks for `width={86}` and `height={48}`, and names the exact `sizes` for a `fill` image in a positioned parent with one fixed width, such as `sizes="128px"`.
- `outtrue/cross-fade-will-change` leaves a wrapper whose `style` already sets `willChange: "transform"`, and reads `initial`, `animate` and `exit` targets held in module constants.
- `outtrue/keyed-presence-children` reports the branches of a ternary, or a chain of them, that share a `key` or have none, and no longer reports a branch whose key differs from the other's, such as `open ? <m.div /> : <m.span key="closed" />`. It also reports a Motion element with `exit` that always renders directly inside `AnimatePresence`, whose exit never runs, and reads through a spread of the component's own props, which can't hold a key.
- `outtrue/lazy-motion-features` reads `domLayout`, which `features` now takes, and reports `drag` where `LazyMotion` loads it, and `onPan`, `onPanStart`, `onPanEnd` and `onPanSessionStart`, which need `domMax`. It leaves a file whose `LazyMotion` loads features it can't name, such as an async loader, and a prop set to `false`.
- `outtrue/no-layout-id-enter-exit` reports only a shared `layoutId`: a string, one another element in the file also writes, or one every item of a `map` renders. It leaves an id built from the item of its list, such as `layoutId={item.id}`, an id written once, and an element whose `initial` or `exit` turns off in one branch.
- `outtrue/no-measure-on-animated` matches the `ref` and the size to the `useMeasure` call in scope, reports a height set from the measured height and a width from the measured width, and reads a renamed size such as `{ height: measured }`. It leaves a size taken from the other dimension, as for an aspect ratio, and one that a condition hands back to the content, such as `loading ? width : "auto"`.
- `outtrue/no-theme-switch-transition` leaves a `ThemeProvider` with a fixed `forcedTheme`, which never switches, and test and story files.
- `outtrue/no-transition-all` also reports `transition-[all]`, `[transition:all_150ms]`, `[transition-property:all]` and a `style` whose `transition` or `transitionProperty` names `all`. It names what changes in the form the project's Tailwind needs, such as `transition-[background-color,scale]`, keeps the token's variants, as in `md:transition-colors`, and reads the classes a condition turns on and the keys a `style` changes. A class in a slot prop such as `iconClassName` is read apart from the component's `style`.
- `outtrue/origin-from-trigger` reports `origin-center` as well as a missing origin, reads Radix's `SubContent`, a wrapper that merges the caller's `className` and a bare `zoom-in-*` beside `animate-in`, and leaves `[transform-origin:var(--transform-origin)]`. On Tailwind 3 it asks for `origin-[var(--transform-origin)]`.
- `outtrue/spring-tokens` reads `type: "spring" as const` and `satisfies`, which it used to skip, and leaves test and story files.
- `outtrue/touch-action-on-drag` leaves an element inside one that sets `touch-none`, `touch-pan-*` or a `touchAction` style or drags with Motion's `drag` or `pinch`, one that scrolls, has `pointer-events-none` or is a form field, a move handler that only stops the event or cancels a long press, and every element of a file that imports a stylesheet.
- `outtrue/transition-covers-change` reports only on Tailwind 4, read from the nearest `package.json` or the installed `tailwindcss`, so `transition-[transform]` beside `scale-*` on Tailwind 3 is left. A list that misses several properties gets one report naming them all, and the list it suggests keeps `transform` when another class or `style` still writes one.
- `outtrue/unique-layout-id` leaves an element a map renders after an early return, one passed as a prop, and one inside a part that renders for the selected item only, such as `Tabs.Panel` or `RadioGroup.Indicator`. The id it suggests is a template key built from the item, such as `` `underline-tab-${tab.id}` ``.
- `outtrue/valid-transition-list` no longer fixes a quoted class string that holds an HTML entity such as `&amp;`, which Oxlint fixed and ESLint did not.
- `outtrue/while-drag-needs-drag` reads `motion` and `m` elements only, so `Reorder.Item` and a component that sets `drag` itself are left, and leaves an element with `dragControls`, whose `start()` runs `whileDrag` without `drag`.
- `outtrue/dev-only-imports` takes any read of the environment as the check, in the file or a layout above a route: `process.env`, `import.meta.env`, an `env` object, `__DEV__`, a destructured or imported `NODE_ENV`, or a flag such as `isDev`. It leaves `*.config.*` files such as `next.config.ts`, tests and stories, and reads an `allowIn` path written from the repo root of a monorepo, with the same deprecation notice as `primitives`.
- `outtrue/disable-needs-reason` reads a reason after three or more dashes, as both linters do, and leaves a `/* oxlint-disable */` block and an `oxlint-disable-line` comment that name no rule, where the two linters disagreed. For a reason written after a colon or one dash, such as `oxlint-disable-next-line no-console: the CLI prints to stdout`, it says to write it after `--`.
- `outtrue/no-comments` leaves ESLint configuration comments such as `/* global google */`, the `cspell:`, `noinspection`, `sourceMappingURL` and `@refresh` directives, license, copyright and generated-file notices however they are worded, `@deprecated` and `@internal` blocks, a one-word language tag such as `/* GraphQL */`, a `// falls through`, the only thing in an empty block and the reason above a lint setting. It leaves `TODO`, `FIXME` and `XXX` to `no-warning-comments`, judges a run of `//` lines by its first line and quotes it, and says to remove an empty comment.
- `outtrue/restricted-classes` matches a class written with `!`, such as `w-screen!`, and keeps the `!` in its fix, leaves a class that a prefix such as `tracking-*` is mapped to, and leaves a banned variant that already sits behind its own media query, such as `[@media(hover:hover)]:hover:`. It no longer reads the variant names of a `cva` call as classes, so a banned `outline` in `buttonVariants({ variant: "outline" })` is left.
- `outtrue/scoped-imports` leaves the files of a scoped module itself, such as `admin.db.test.ts` beside `admin.ts`, and reads an `allowIn` path written from the repo root of a monorepo, with the same deprecation notice as `primitives`. It says a module listed with an empty `allowIn` must not be imported anywhere.
- `no-raw-values` reports and fixes an exact percentage or full dynamic viewport height that Tailwind names: `w-[50%]` becomes `w-1/2` and `min-h-[100dvh]` becomes `min-h-dvh`. It leaves a color function that reads a variable, such as `fill="hsl(var(--background))"`, the colors of an SVG `<mask>`, `<clipPath>` or CSS mask, test files, and a file that imports a module listed in its new `exempt` option, such as `next/og`, `satori` or React Email.
- `known-tokens` reports a color name the theme does not define, such as `bg-red-background` or the typo `border-zin-500`, and names the color to write. `defaults` takes Tailwind's `mauve`, `mist`, `olive` and `taupe` too, and the rule stays quiet on Tailwind 3 and when an `@plugin` or an import it can't read may add colors.
- `no-inline-style` names the class for a keyword value in a project with Tailwind, such as `flex` for `display: "flex"`, and reports a color that reads a variable, such as `color: "hsl(var(--primary))"`, which `no-raw-values` leaves. It leaves a longhand next to a shorthand that stays inline, such as `maskComposite` beside `mask: HOLES`, test files, and a file that imports `@vercel/og`, `satori`, React Email or `@react-pdf/renderer` as well as `next/og`.
- `no-theme-overrides` leaves an outline offset written in brackets or as a variable, such as `dark:outline-offset-[3px]`, which it used to report as a color.
- `semantic-tokens-only` keeps the variant, opacity modifier and `!` on the variable it names and fixes to, so `hover:!text-gray-900/50` becomes `hover:!text-ink/50`. It skips a file that imports a module listed in its new `exempt` option, such as `next/og`, `satori` or React Email, whose classes are not compiled against the theme.
- `layout-only-classname` takes `slots`, off by default and on in `configs/all.json`, which checks a prop such as `indicatorClassName` on a primitive the same way as `className`. It accepts classes that change how a primitive behaves rather than how it looks, such as `overflow-*`, `touch-*`, `truncate` and `text-balance`, and classes that place, hide or contain it, such as `float-*`, `invisible` and `@container`, and leaves icons and a primitive whose file has no look of its own.
- `classname-passthrough` follows props passed on through a type assertion such as `props as ButtonProps`, `this.props`, a call such as `omit(props, "open")` or an object spread, and accepts a `className` read out of `props` while `props` is still spread. It skips a function in the primitives folder that renders no element.
- `closed-variants` leaves a prop that takes a number, such as `size?: number` on an icon, which is a measurement, and suggests `"sm" | "md" | "lg"` for an open `size`.
- `icon-button-label` reports a button whose only text is hidden at the smallest breakpoint, such as `<span className="hidden lg:inline">` beside an icon, and `oxlint --fix` writes `max-lg:sr-only` in place of `hidden`. It reads a label on the element a button renders through `render` and a camelCase `ariaLabel`, accepts an icon that names the button itself, such as an `<svg>` with a `<title>`, and under Oxlint also reports an icon button whose only other content is `&nbsp;`, as ESLint did.
- `no-duplicate-primitives` leaves a file in a Next.js route beside its `page` or `layout`, such as `app/blog/_components/card.tsx`, matches an icon only with an icon, and counts a `.ts` or `.js` primitive only when it exports a component.
- `no-rebuilt-primitives` names `Label` for a hand-styled `<label>` that holds only text, `Kbd` for a `<kbd>` and `Separator` for an `<hr>`, when the primitive's file renders that element or a library part for it. It leaves an unstyled `<button>` or `<input>` that a part renders through `render` or `asChild`, a fixed layer behind the page such as `fixed inset-0 -z-10`, and an element in a file named after the primitive it would name, and no longer counts an icon such as `icons/text-area.tsx` as a primitive.
- `primitive-naming` leaves hooks such as `use-small-screen.ts`, modules that export no component, and tests and stories. In an icons folder only `old` and version words such as `v2` report, and the fix it names keeps the casing of the file.
- `complete-composition` reads a part imported under another name, such as `AccordionTrigger as Trigger`, and names the element as written. It skips tests and stories, and a composition whose children come through a prop or any expression but text, such as `<Accordion children={items} />` or `{await load()}`.
- `index-in-sync` reports an index line with nothing between its colon and its path and asks what the component is for, unless the lines below describe it; set the new `descriptions` option to `false` to leave these lines. It finds a component listed as a link, a table row, a numbered item, a heading or on the last line, leaves a line whose file exists, such as a stylesheet, and reads `INDEX.md` in the primitives folder when `src/design-system/INDEX.md` does not exist.
- `no-boolean-variants` names the value to write instead, such as `variant="primary"` for `isPrimary` or `size="large"` for `large`.
- `no-deprecated` reports and fixes a deprecated path in a re-export and a dynamic `import()`.
- `one-way-imports` leaves tests and stories, and an import into a level whose folder does not exist. When an import from a higher level brings no component, such as a server action, it names the module to move: `Move @/app/actions/waitlist out of src/app, or pass what this needs through props.`
- `wrapped-libraries` reports only an import that brings a component, so hooks, constants and utilities such as Radix's `Slot`, Base UI's `useRender` and React Aria's `Pressable` pass, and so do `@radix-ui/react-icons`, `@radix-ui/colors` and `@radix-ui/react-slot` unless `libraries` lists them by name. It leaves config files, tests and stories, and reports nothing while the primitives folder does not exist.
- `no-cross-surface-imports` reports only an import that brings a component, treats `common` and `shared` folders as shared by default, and accepts an import from any primitives folder, not only the first. It leaves tests and stories, and reports nothing while the primitives folder does not exist.
- `no-important` leaves a class that reads a `--shiki-` variable, such as `dark:[&_span]:text-(--shiki-dark)!`, since Shiki writes each token's color inline.
- `no-reach-in-selectors` leaves a variant that styles the component by what holds it or by a sibling, such as `[.dark_&]:mt-2`, `[&+p]:mt-2` or `[&+&]:mt-2`. Only a combinator after the `&` reaches inside.
- `prefer-shorthand` reports `100vh` in an arbitrary height such as `min-h-[calc(100vh-4rem)]` or a `style` height, and fixes it and `h-screen` to `dvh`, staying quiet where a dynamic height beside it applies. It names the bare step for a numeric `z-[n]`, such as `z-999` for `z-[999]`, and `oxlint --fix` writes it.

### Fixes

- `inert-when-invisible` leaves form fields unchanged so their values still submit. `reduced-motion-scroll` skips custom scroll APIs. `no-raw-values` checks the root font size and theme spacing before rewriting lengths.
- `visible-focus` matches focus styles from the theme and imported CSS to the control they affect. `label-in-name` reads static inline text, and `no-hidden-focusable` checks hidden ancestors even when the child has its own `aria-hidden`.
- Rules such as `minmax-fr-tracks` evaluate shared class constants at each use and report identical findings once.

- Oxlint and ESLint read text and class strings written with an HTML entity the same way, as the character it stands for, so `Click&nbsp;here` and `Don&apos;t` get the same reports under both. A class string that holds an entity is reported without a fix, which the two linters wrote differently.
- Rules that skip test files also skip `.test`, `.spec` and `.stories` files with any JavaScript or TypeScript extension, such as `.test.mts`, and every file in a `__tests__`, `__mocks__`, `__fixtures__`, `test`, `tests` or `fixtures` folder. That includes a package of its own inside such a folder, such as `packages/registry/test/fixtures/app`. A `test`, `tests` or `fixtures` folder under `app/` or `pages/` is a route, and its files are still checked.
- A folder or glob option written with `./` at the start, such as `"./src/components/ui"` or `allowIn: ["./src/lib/billing/**"]`, means the same as without it. It used to match nothing, so `outtrue/scoped-imports` reported the very files `allowIn` allowed. So does an `alias` written the way `tsconfig.json` writes its `paths`, such as `{ "@/": "./src/" }`, which made the primitive rules report the primitives themselves.
- `settings.outtrue` accepts `terms` for `outtrue/smart-punctuation`. Only `alias`, `functions`, `primitives`, `spacing`, `terms` and `theme` pass from it to the rules. Any other key used to reach every rule as an option, so an `allow` there silenced `outtrue/no-comments`, and it is now left out with a notice on stderr, as is a value of the wrong type, with what to write, such as `Write ["cn"].`
- `outtrue-baseline` names the baseline file when Oxlint could not load its config because that file does not exist yet, with the command that creates it: `echo '{}' > lint/outtrue-baseline.json`. When Oxlint printed no JSON report, it says so. It used to fail on both with a JSON parse error. Given ESLint's JSON report, it says it reads Oxlint's, where it used to fail with a stack trace.
- `withBaseline` also writes the baseline into each of `overrides`. A rule turned on in an override got none, and an override that set the rule again dropped the top-level baseline, so the violations it recorded failed.
- Rules that read the theme find it when `theme` is unset: the nearest stylesheet that imports `tailwindcss` from a folder holding the linted file, or else the one nearest it, read with the stylesheets it imports through a relative path, the alias or a package, but not one imported for `reference`. What a stylesheet writes itself wins over what it imports, as in Tailwind. They used to read only `app/globals.css` in the source folder, so a theme in `src/styles/globals.css` gave `known-tokens` and `outtrue/concentric-radius` nothing to read.
- The class rules of both plugins read a prop named like `iconClassName` or `popoverContentClassName` the same way as `className`, so a raw color or a `!` moved into a slot prop no longer gets past them, and a baseline may need writing again. `no-rebuilt-primitives`, `icon-button-label`, `no-reach-in-selectors` and, without `slots`, `layout-only-classname` still read only `className` and `class`.
- The class rules read a module constant only where no local of the same name hides it, including one declared in a `switch` case or with `var` in a block, so a local's classes are no longer checked as the constant's.
- The class rules no longer read the variant names of a `cva` call as classes: the keys under `variants`, the values in `defaultVariants` and `compoundVariants`, and the props of a call not in `functions`, such as `buttonVariants({ variant: "outline" })`. A rule that weighs every class of an element stays quiet on one with Solid's `classList`.
- `outtrue/smart-punctuation` reads a string inside a fragment, a template literal with no values and both branches of a condition, such as `{saving ? "Saving..." : "Save"}`. It leaves text in an element named for code, such as `CodeBlockContent`, `Kbd` or `SyntaxHighlighter`, and text set in `whitespace-pre`, and `syntax` joins the default `skip` list.
- The rules that check a `style` object read one written with CSS property names, as Solid writes it, such as `{ "text-wrap": "balance" }`.

## 0.8.1

2026-12-10

- `outtrue/concentric-radius` reads a theme radius written in steps of the spacing scale, such as `--radius-lg: --spacing(2)` or `calc(var(--spacing) * 2)`. It used to skip every element with such a radius, so the rule reported nothing in a project whose theme is written that way.

## 0.8.0

2026-12-10

- Added a second plugin, `outtrue`, for rules outside the design system. Load it from `outtrue/code` and name its rules `outtrue/<rule>`, or extend `configs/code-recommended.json` or `configs/code-all.json`. The design-system rules and configs are unchanged.
- Added `outtrue/no-comments`, `outtrue/disable-needs-reason`, `outtrue/valid-transition-list`, `outtrue/no-transition-all`, `outtrue/scoped-imports`, `outtrue/restricted-classes`, `outtrue/spring-tokens`, `outtrue/concentric-radius`, `outtrue/cross-fade-will-change`, `outtrue/dev-only-imports`, `outtrue/sized-next-image`, `outtrue/touch-action-on-drag`, `outtrue/copy-terms`, `outtrue/no-zoom-lock`, `outtrue/explicit-date-locale`, `outtrue/no-layout-id-enter-exit` and `outtrue/no-link-in-button-part`.
- Added twenty-seven more rules to the second plugin, for accessibility, classes that do nothing, type, copy and Motion: `outtrue/no-paste-block`, `outtrue/aria-label-needs-role`, `outtrue/label-contains-text`, `outtrue/dialog-needs-name`, `outtrue/no-hidden-live-region`, `outtrue/no-double-disabled`, `outtrue/no-disabled-submit`, `outtrue/no-number-input-for-codes`, `outtrue/muted-autoplay`, `outtrue/no-dead-variants`, `outtrue/complete-truncation`, `outtrue/transition-covers-change`, `outtrue/no-w-screen`, `outtrue/origin-from-trigger`, `outtrue/tabular-numbers`, `outtrue/text-wrap`, `outtrue/no-low-level-font-settings`, `outtrue/woff2-fonts`, `outtrue/font-preload-crossorigin`, `outtrue/smart-punctuation`, `outtrue/no-typed-uppercase`, `outtrue/no-theme-switch-transition`, `outtrue/unique-layout-id`, `outtrue/keyed-presence-children`, `outtrue/while-drag-needs-drag`, `outtrue/no-measure-on-animated` and `outtrue/lazy-motion-features`. `code-recommended` turns on the sixteen that only report code that does nothing or is not announced.
- Added `configs/code-strict.json` and `configs.strict`, with seven rules for accessibility, type and layout that ask for a change of habit: `outtrue/min-hit-area`, `outtrue/input-autocomplete`, `outtrue/stable-live-region`, `outtrue/descriptive-link-text`, `outtrue/input-16px-on-mobile`, `outtrue/antialiased-on-root` and `outtrue/logical-properties`.
- `outtrue/touch-action-on-drag` reads Motion's `onPan` and `onPanStart`.
- `known-tokens` looks for its default theme in the source folder the alias names, so a project with `{ "@/": "" }` reads `app/globals.css` without setting `theme`. It used to look only in `src/app/globals.css` and report nothing there.
- Every rule takes `alias` as an option, and a rule's own `primitives` takes one folder as a string as well as a list.
- `no-rebuilt-primitives` and `icon-button-label` read an attribute written in braces, such as `type={"checkbox"}`, the same as a quoted one. `icon-button-label` also reports a button whose icon sits beside a JSX comment.
- `outtrue-baseline` and `withBaseline` key a rule of the second plugin with its plugin name, such as `"outtrue/no-comments"`. Existing baseline files read the same as before.

## 0.7.0

2026-12-06

- The class rules read a `class` attribute the same as `className`, so they cover the JSX of Solid, Preact and Qwik. `layout-only-classname` and `no-template-classname` name the attribute the file uses, and `classname-passthrough` reports a `class` prop that never reaches an element.

## 0.6.0

2026-12-02

- The rules now run under ESLint as well as Oxlint. Register the plugin as `design-system` in a flat config with `@typescript-eslint/parser`, on ESLint 9.30 or later, and take `rules` from a shipped config. Both linters report the same messages in the same places and `eslint --fix` writes the same fixes. The baseline counts what an `eslint-disable` comment silences the way ESLint reads it.
- The plugin ships `configs.base`, `configs.recommended` and `configs.all` with the same rules as the JSON files, and its types now pass `defineConfig` in a typed `eslint.config.ts`. Write `rules: outtrue.configs.recommended.rules`.
- `oxlint` is now an optional peer, so npm no longer installs it automatically. Install it next to `outtrue` to lint with Oxlint.

## 0.5.0

2026-11-30

- An alias that points at a folder the project does not have is now reported when `primitives` itself exists, such as `components/ui` in a project with no `src` folder. It used to leave `layout-only-classname` and `no-reach-in-selectors` quiet. It is reported from a file that imports through the alias, and the message names the alias to set.
- `icon-button-label` accepts a `title` as the label, since it gives the button a name a screen reader announces. Set `labels` to `["aria-label", "aria-labelledby"]` to keep reporting it.

## 0.4.0

2026-11-30

- `no-raw-values` names the step for a whole-pixel width on a ring, border, outline, divider or underline, so `focus-visible:ring-[3px]` is reported as `focus-visible:ring-3`, and `oxlint --fix` writes it.
- A `primitives` folder that is missing because the project has no `src` folder is now reported, where it used to leave the primitive rules quiet. It is reported from a file that imports through the alias, and the message names the alias to set: `{ "@/": "" }`. A folder with no such file, such as a workspace root, is still left alone.

## 0.3.1

2026-11-30

- Removed `single-export-default`. Whether a component is a default or a named export is a module convention that the `import` plugin rules already cover in both directions, and the rule contradicted `import/no-default-export`. Delete `design-system/single-export-default` from a config that names it; `all` no longer turns it on.

## 0.3.0

2026-11-28

Upgrading from 0.2:

- Regenerate the baseline with `OUTTRUE_BASELINE=off npx oxlint -f json . | npx outtrue-baseline <file>`. Silenced violations no longer count and more cases are recognized, so a 0.2 baseline can be above the real count, and a file under its count fails.
- Folders are now read from the nearest `package.json`, not from where Oxlint runs. In a monorepo linted from its root, write `primitives`, `layers` and `surfaces` relative to the package: `src/components/ui`, not `apps/web/src/components/ui`. The old form still works. Oxlint prints a one-time deprecation notice with the value to write, on stderr, so it never fails the run.
- The peer range is now `oxlint >=1.92.0 <2`. JS plugins are still alpha in Oxlint, so a new major is checked before the range opens.
- `oxlint --fix` writes Tailwind v4 class names, such as `p-0.75` or `w-50`. On Tailwind v3 review the fixes, or don't run `--fix`.
- `withBaseline` needs `oxlint.config.ts`, which Oxlint loads with Node's type stripping, so Node 22.18 or later. The plugin itself runs on `^20.19.0 || >=22.12.0`.

- Folders are read from the nearest `package.json` at or below the directory Oxlint runs in, so a monorepo linted from its root works. Baseline keys stay relative to where Oxlint runs.
- The shared `primitives` setting can be an aliased import prefix such as `@/components/ui/` for every rule, and `settings["design-system"].alias` sets the alias once.
- `layers` in `one-way-imports` and `surfaces` in `no-cross-surface-imports` can be written as an aliased import prefix or with a trailing slash, like `primitives`.
- `one-way-imports` puts the shared primitives folder below `src/components` and `src/app` when `layers` is not set.
- `layout-only-classname`, `no-reach-in-selectors` and `complete-composition` know a primitive imported from the folder's index, such as `@/components/ui`.
- A violation silenced with an `oxlint-disable` comment no longer counts against the file's baseline.
- `no-raw-values` leaves `href`, `to`, `id` and other attributes that hold a reference, so `href="#feed"` is not read as a color.
- `closed-variants` and `no-boolean-variants` only check props: a type named `…Props` or the type of a component's first parameter.
- `no-theme-overrides` no longer reads `dark:text-sm/6` or `dark:bg-opacity-50` as a color.
- `no-duplicate-primitives` leaves the files Next.js names inside `app`, such as `icon.tsx` and `loading.tsx`.
- `icon-button-label` counts anything imported from an icon library as an icon, so `<X />` from `lucide-react` is checked. It takes `libraries`.
- `no-cross-surface-imports` accepts a `primitives` folder written with a trailing slash.
- `oxlint --fix` rewrites a length that is a step on the spacing scale, `w-4 h-4`, a raw token listed in `suggest` and a deprecated import path.
- `settings["design-system"].functions` sets the class functions once for every rule that reads classes.
- `outtrue-baseline` takes the file to write, and `OUTTRUE_BASELINE=off` makes the rules ignore the baseline, so one command rewrites an existing baseline.
- Added `withBaseline`, which passes every rule its part of the baseline file in `oxlint.config.ts`.
- In an editor, the missing-folder warning stays on one file instead of disappearing.
- The package installs on the Node versions Oxlint supports, `^20.19.0 || >=22.12.0`.
- With several primitives folders and no `layers`, `one-way-imports` puts them all on the lowest level instead of ordering them against each other.
- A negative length in brackets, such as `mt-[-16px]`, is reported without a fix.
- A folder written from the repo root, such as `apps/web/src/components/ui`, still resolves in that package, and a one-time deprecation notice goes to stderr instead of a lint error.
- A `package.json` inside the source folder, such as `src/app/package.json`, no longer moves the package root. A folder counts as a package when it holds the first folder of `alias` or `primitives`, `src` by default.
- The missing-folder warning is only given in the package Oxlint runs in, so a monorepo package without primitives is not reported.
- With `alias` set, the default folders follow the alias: `@/design-system` for `primitives`, `@/design-system/INDEX.md` for `index`, `@/components` for `surfaces` and `@/components` and `@/app` for `layers`.
- `outtrue-baseline` leaves out the missing-folder warning and the under-count message.
- A `disable-line` block comment before the code on its line no longer counts as silencing it, as in Oxlint.
- In an editor, a primitive file added to a subfolder of the primitives folder is picked up.
- The fixes keep a variant (`min-[320px]:w-80`) and a modifier with a slash of its own (`bg-primary/[calc(1/2)]`).
- `w-* h-*` is still reported but only fixed to `size-*` when `size-` takes the value and nothing else on the element sets a width or height, so a theme key such as `w-card h-card` and `size-8 w-4 h-4` are left as they are.
- A cva variant key and a class in a shared constant are reported but no longer rewritten.
- `no-raw-values` leaves `content`, `action`, `formAction`, `headers`, `itemID`, `itemRef`, `poster` and the ARIA attributes that hold ids, a `#` inside `url()` or quoted text, and `content-[...]`.
- `no-theme-overrides` reads `dark:shadow-*` as a color only when it looks like one, so a theme shadow such as `dark:shadow-card` is left.
- `no-rebuilt-primitives` names `Input` only for an input that takes text, and leaves a `fixed inset-0` layer with `aria-hidden` or `pointer-events-none`.
- `no-reach-in-selectors` leaves an arbitrary variant that targets the element itself, such as `[&:hover]` or `[&[data-state=open]]`.
- `index-in-sync` matches an index line that names the file with its extension, such as `components/button.tsx`.
- `index-in-sync` only reads a line as an entry when its code span names a file or a path, so `- Package manager: \`pnpm\`` in `AGENTS.md` is left. A path to a folder that exists, such as `src/app`, is left too.
- `single-export-default` only reports a lone export it can rewrite, a plain function. `forwardRef`, `createContext`, enums, classes and values are left. It stays out of `recommended` and is on in `all`.
- `icon-button-label` reports an icon-only button whose `aria-label` or `aria-labelledby` is empty or only spaces.

## 0.2.2

2026-11-27

- `icon-button-label` leaves a button with `aria-hidden`, or one rendered as a non-interactive element through a literal `as` prop. `aria-hidden={false}` and `aria-hidden="false"` are still reported.
- `no-theme-overrides` no longer reads a named width such as `border-hairline` or `border-t-hairline` as a color. It takes `sizes`, which lists more width names.
- `no-rebuilt-primitives` counts `<input hidden>` as a hidden input, and no longer reports an `<output>` that fills the screen as a hand-built overlay.
- `classname-passthrough` follows `className` under the name it was destructured to, and when it is forwarded as the fallback of a destructuring default.
- `no-raw-values` reads a number sign followed only by digits, such as `#1234`, as text unless the attribute paints, like `fill` or `stroke`.

## 0.2.1

2026-11-27

- `layout-only-classname` takes `allowFor`, which lists `allow` patterns per component name, such as padding on `Card` or `Dialog.Content`.
- `layout-only-classname` tests `allow` patterns against a class with its variants as well as without, so `hover:bg-muted` can be allowed while `bg-muted` is still reported.
- `no-cross-surface-imports` takes `composers`, the surfaces that may import any other, such as an app shell.

## 0.2.0

2026-11-25

- A `primitives` folder that does not exist is now reported instead of silently turning the primitive rules off. The same goes for a project with no folder set and no `src/design-system`.
- `layout-only-classname` accepts `sr-only` and `not-sr-only` on a primitive.
- Added `wrapped-libraries`, `no-duplicate-primitives`, `no-boolean-variants` and `no-theme-overrides`.
- `recommended` now includes `no-rebuilt-primitives`, `no-duplicate-primitives` and `wrapped-libraries`.
- `no-rebuilt-primitives` only names a primitive whose file exists, unless `elements` or `overlay` is set.
- `no-inline-style` leaves a color to `no-raw-values`, so one line is no longer reported twice.
- `prefer-shorthand` takes `square`, `dvh` and `zIndex` to turn each check off.
- `primitive-naming` no longer bans `new`, `free` and `settings`.

## 0.1.3

2026-11-25

- No rule changes. The repository is now a single package.

## 0.1.2

2026-11-25

- The primitives folder is set once, under `settings["design-system"].primitives`, for every rule that needs it.
- Fixed false errors in several rules.

## 0.1.1

2026-11-24

- Added `no-template-classname`.
- `layout-only-classname` accepts more placement classes.

## 0.1.0

2026-11-24

- First release.
