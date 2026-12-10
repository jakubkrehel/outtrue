# Options

Every rule also takes `baseline`: the number of violations each file is still allowed.

Set the primitives folder once for every rule that needs it. A rule's own `primitives` option still wins:

```json
{
  "settings": { "design-system": { "primitives": "src/components/ui" } }
}
```

The setting is a folder or an aliased import prefix such as `@/components/ui/`. Set `alias` beside it when the project's is not `@/` to `src/`, such as `{ "@/": "" }` in a project with no `src` folder, and `functions` when classes go through other calls than `cn`, `cva`, `clsx` and `twMerge`. `spacing` and `theme` can be set here too, so every rule that reads them agrees:

```json
{
  "settings": {
    "design-system": {
      "alias": { "~/": "app/" },
      "functions": ["cn", "cva", "tv"],
      "primitives": "~/components/ui"
    }
  }
}
```

Folders are read from the nearest `package.json` at or below the directory Oxlint runs in, so in a monorepo linted from its root `src/components/ui` means the one in each package. Baseline keys stay relative to where Oxlint runs. Run Oxlint from the folder that holds its config: from a folder below, such as `src`, the folders no longer match and the primitive rules report the primitives themselves. A folder counts as a package when it holds the first folder of `alias` or `primitives`, `src` by default, so a `package.json` inside `src` is skipped. A folder written from the repo root, such as `apps/web/src/components/ui`, still works, and a one-time deprecation notice with the value to write goes to stderr. It is not a lint error, so it never fails a run.

A `primitives` folder that does not exist is reported once per run, in the package Oxlint runs in. So is a project with no folder set and no `src/design-system`. An import prefix that points at a package is not checked. When the `src` folder itself is missing, the folder is reported only from a file that imports through the alias, such as `@/components/ui/button`, and the message names the `alias` to set. A workspace root, which has no such file, stays quiet. The same kind of file is where an alias that points at a missing folder is reported when `primitives` itself exists, such as `components/ui` in a project whose `@/` imports are still read from `src/`.

`oxlint --fix` rewrites what has one exact replacement: a length that is a step on the spacing scale, a whole-pixel width on a ring, border, outline, divider or underline such as `ring-[3px]`, `w-4 h-4`, a raw token listed in `suggest` and a deprecated import path. It writes Tailwind v4 names. A negative length, a square `size-` can't express or that another width or height would override, an object key and a class in a shared constant are reported without a fix.

With no theme file found, `known-tokens` reports nothing.

A color in a `style` object is reported by `no-raw-values` alone. `no-inline-style` reports the other fixed values.

| Rule                             | Option                                                                                                                                                                              | Default                                                                                                 |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `no-raw-values`                  | `functions`: calls whose string arguments are classes                                                                                                                               | `cn`, `cva`, `clsx`, `twMerge`                                                                          |
| `no-raw-values`                  | `spacing`: pixels per step of the spacing scale                                                                                                                                     | `4`                                                                                                     |
| `no-raw-values`                  | `text`: attributes that hold content, where a color value is not styling                                                                                                            | `placeholder`, `alt`, `title`, `aria-label`, `aria-description`, `label`, `value`, `defaultValue`       |
| `layout-only-classname`          | `primitives`: import path prefixes or folders that mark a primitive                                                                                                                 | `src/design-system/components`                                                                          |
| `layout-only-classname`          | `allow`: regular expressions for extra classes to permit, tested with and without the class's variants                                                                              | none                                                                                                    |
| `layout-only-classname`          | `allowFor`: the same, per component name as written, such as padding on `Card` or `Dialog.Content`                                                                                  | none                                                                                                    |
| `one-way-imports`                | `layers`: folders ordered lowest first                                                                                                                                              | the primitives folder, `src/components`, `src/app`                                                      |
| `no-rebuilt-primitives`          | `elements`: tag mapped to the component to use. `tag[type=value]` narrows it and an empty string allows the tag. An input that takes no text only matches its own `tag[type=value]` | `button`, `input`, `textarea` and checkbox, radio and range inputs, with hidden and file inputs allowed |
| `no-rebuilt-primitives`          | `elements` left unset only names primitives whose file exists in the primitives folder. The same goes for `overlay`                                                                 |                                                                                                         |
| `no-rebuilt-primitives`          | `overlay`: the component a `fixed inset-0` layer should be. A layer with `aria-hidden` or `pointer-events-none` is left                                                             | `Dialog`                                                                                                |
| `index-in-sync`                  | `index`: the file that lists every component                                                                                                                                        | `src/design-system/INDEX.md`                                                                            |
| `index-in-sync`                  | `ignore`: regular expressions for files the index leaves out                                                                                                                        | tests, stories and `index` files                                                                        |
| `complete-composition`           | `parts`: component mapped to its required parts                                                                                                                                     | none                                                                                                    |
| `closed-variants`                | `props`: prop names that must be a closed union                                                                                                                                     | `variant`, `size`                                                                                       |
| `semantic-tokens-only`           | `scales`: raw palette names                                                                                                                                                         | the Tailwind palette                                                                                    |
| `semantic-tokens-only`           | `suggest`: raw class mapped to its variable, named in the message                                                                                                                   | none                                                                                                    |
| `no-deprecated`                  | `components`, `props` and `imports`: old name mapped to new. A prop is keyed `Component.prop`                                                                                       | none                                                                                                    |
| `primitive-naming`               | `banned`: words a primitive file name can't contain                                                                                                                                 | page, tier and variant words such as `pricing`, `pro`, `large`                                          |
| `no-template-classname`          | `compose`: the function the message names for joining classes                                                                                                                       | `cn`                                                                                                    |
| `icon-button-label`              | `components`: buttons to check. `icons`: regular expression for icon element names                                                                                                  | `Button`, names starting or ending in `Icon`                                                            |
| `icon-button-label`              | `libraries`: packages whose every import is an icon                                                                                                                                 | Lucide, Heroicons, Phosphor, Radix Icons, Tabler, Remix Icon and React Icons                            |
| `icon-button-label`              | `labels`: attributes that name the button                                                                                                                                           | `aria-label`, `aria-labelledby`, `title`                                                                |
| `no-cross-surface-imports`       | `surfaces`: folders whose direct children are surfaces                                                                                                                              | `src/components`                                                                                        |
| `no-cross-surface-imports`       | `shared`: surfaces any other may import, such as shared page chrome                                                                                                                 | none                                                                                                    |
| `no-cross-surface-imports`       | `composers`: surfaces that may import any other, such as the app shell that assembles them                                                                                          | none                                                                                                    |
| `no-cross-surface-imports`       | `primitives`: the folder a shared component moves to. An import from it always passes                                                                                               | `src/design-system/components`                                                                          |
| `known-tokens`                   | `theme`: CSS files that define the `--color-*` tokens. Stylesheets they import by a relative path are read too                                                                      | `app/globals.css` in the source folder                                                                  |
| `known-tokens`                   | `defaults`: also accept the steps of Tailwind's default palette                                                                                                                     | `true`                                                                                                  |
| `no-important`                   | `allow`: regular expressions for classes that may use `!`, such as one overriding a third-party inline style                                                                        | none                                                                                                    |
| `no-inline-style`                | `allow`: style properties that may hold a fixed value                                                                                                                               | none                                                                                                    |
| `no-inline-style`                | `motion`: element roots whose `style` holds animation values. `exempt`: imports that mark a file with no CSS                                                                        | `motion`, `m` and `next/og`                                                                             |
| `prefer-shorthand`               | `square`, `dvh` and `zIndex`: turn each check off with `false`                                                                                                                      | `true`                                                                                                  |
| `wrapped-libraries`              | `libraries`: packages only the design system may import. A type import always passes                                                                                                | Base UI, Radix, Headless UI, Ark UI and React Aria Components                                           |
| `no-duplicate-primitives`        | `allow`: file names that may repeat a primitive's, lowercase with no dashes                                                                                                         | none                                                                                                    |
| `no-theme-overrides`             | `variants`: theme variants to check                                                                                                                                                 | `dark`                                                                                                  |
| `no-theme-overrides`             | `sizes`: names of width tokens, which are not colors                                                                                                                                | `hairline`, `thin`, `thick`                                                                             |
| `no-boolean-variants`            | `names`: looks a boolean prop can't be named after, with or without `is` or `has`                                                                                                   | variant and size words such as `primary`, `ghost`, `large`                                              |
| rules that tell primitives apart | `primitives`: the folders or import prefixes that hold them                                                                                                                         | `src/design-system`                                                                                     |
| every rule                       | `alias`: import prefixes mapped to folders                                                                                                                                          | `@/` to `src/`                                                                                          |
| every rule                       | `baseline`: violations allowed per file                                                                                                                                             | none                                                                                                    |

## The outtrue plugin

The rules loaded from `outtrue/code` take the same `baseline` option and read `alias` and `functions` from `settings["design-system"]`.

| Rule                     | Option                                                                                                                                                              | Default                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `no-comments`            | `jsdoc`: leave every JSDoc block, for a library that documents its API                                                                                              | `false`                                                                     |
| `no-comments`            | `allow`: regular expressions for comments to leave, tested against the text inside the comment                                                                      | none                                                                        |
| `scoped-imports`         | `imports`: module mapped to `{ "allowIn": [...], "message": "..." }`. `allowIn` lists folders, files or globs. `message` says what to use instead                   | none                                                                        |
| `restricted-classes`     | `classes`: class or variant mapped to what to write. A variant ends in `:`, and `tracking-*` matches by prefix. A value with a space is read as advice, not a class | none                                                                        |
| `spring-tokens`          | `tokens`: the module that holds the springs, such as `@/lib/motion`                                                                                                 | none                                                                        |
| `concentric-radius`      | `theme`: CSS files that define `--radius-*` and `--spacing`. `spacing`: pixels per step of the spacing scale                                                        | `app/globals.css` in the source folder and `4`                              |
| `cross-fade-will-change` | `props`: props that take a swapped icon, such as `activeIcon`. `icons`: regular expression for icon element names                                                   | none, and names starting or ending in `Icon`                                |
| `cross-fade-will-change` | `elements`: element roots that animate                                                                                                                              | `motion`, `m`                                                               |
| `dev-only-imports`       | `packages`: dev tools that must not be imported statically. `routes`: folders whose pages and route handlers are dev-only                                           | none                                                                        |
| `dev-only-imports`       | `allowIn`: files that may import a dev tool statically, such as one that is itself loaded behind the check                                                          | none                                                                        |
| `sized-next-image`       | `spacing`: pixels per step of the spacing scale                                                                                                                     | `4`                                                                         |
| `touch-action-on-drag`   | `elements`: element roots checked besides HTML tags                                                                                                                 | `motion`, `m`                                                               |
| `copy-terms`             | `terms`: text mapped to how the project writes it. An empty string means the text is not used at all. Matching ignores case and stops at word edges                 | none                                                                        |
| `copy-terms`             | `attributes`: attributes that hold copy. `skip`: elements whose text is not copy                                                                                    | `alt`, `title`, `aria-label` and similar, and `code`, `pre`, `kbd`          |
| `no-link-in-button-part` | `parts`: part names that render a button. `links`: elements that are links. `components`: your wrappers of those parts, such as `DialogClose`                       | `Close`, and `a` and `Link`, and none                                       |
| `no-link-in-button-part` | `libraries`: packages whose parts are checked                                                                                                                       | Base UI                                                                     |
| `lazy-motion-features`   | `features`: what the app's `LazyMotion` loads, for files that don't import it themselves. `elements`: element roots that are lazy                                   | read from the file's imports, and `m`                                       |
| `smart-punctuation`      | `attributes`: attributes that hold copy. `skip`: elements whose text is not copy                                                                                    | `alt`, `title`, `aria-label` and similar, and `code`, `pre`, `kbd`          |
| `no-typed-uppercase`     | `allow`: words written in capitals, such as a product name. `skip`: elements whose text is not copy                                                                 | common acronyms such as `API` and `URL`, and `code`, `pre`, `kbd`           |
| `min-hit-area`           | `size`: the smallest target in pixels. `spacing`: pixels per step of the spacing scale                                                                              | `24` and `4`                                                                |
| `descriptive-link-text`  | `links`: elements that are links. `texts`: link texts that name no destination, lowercase                                                                           | `a` and `Link`, and `click here`, `here`, `learn more`, `more`, `read more` |
| rules that read classes  | `functions`: calls whose string arguments are classes                                                                                                               | `cn`, `cva`, `clsx`, `twMerge`                                              |

What each rule leaves alone, so it stays quiet when it can't tell:

- `no-comments` leaves `eslint-`, `oxlint-`, `biome-ignore` and `@ts-` directives, bundler and coverage pragmas, license headers that start with `!`, and JSDoc types in `.js`, `.mjs`, `.cjs` and `.jsx` files. A comment the code needs is one for the baseline or the `allow` option.
- `valid-transition-list` reports a name that is not a CSS property only when it is a Tailwind name such as `colors` or within two letters of a common property. `oxlint --fix` removes a space in the list.
- `concentric-radius` reports a direct, only child when both radii and a uniform `p-*` are written as literal classes with no variant. In a `flex` or `grid` parent it also reports the first child, which sits in the top left corner whatever follows it and whatever size it has, and reads the padding of each side. There a child with a width and a height that sits further from the left edge than from the top is reported for the uneven space, since no radius is concentric with both. Under `items-center` it works out the space above the child from an `h-*` on each of the two, and stays quiet without them or with `min-h-*`. It leaves padding wider than 8px, where the two corners are too far apart to read as one shape, a child with a margin, an order or its own alignment, a sibling with an order, a grid placement or classes it cannot read, a `min-h-*` or `max-h-*` beside the height it centers in, a reversed or justified parent, `rounded-full` and a theme radius it cannot resolve to pixels. It resolves `px`, `rem`, `--spacing(n)` and `calc(var(--spacing) * n)`.
- `cross-fade-will-change` reports a keyed `m.*` element directly inside `AnimatePresence` that animates `scale` and holds one icon. The icon itself is reported only when it has a `className` to add to.
- `dev-only-imports` accepts a dynamic `import()` in a file that reads `process.env.NODE_ENV` or `import.meta.env`, and a route with that check in itself or a `layout` above it.
- `sized-next-image` leaves an image with `sizes`, `unoptimized`, a `loader`, spread props or an `.svg` source. The width check needs one fixed `w-*` or `size-*` class with no variant.
- `touch-action-on-drag` reads `onTouchMove`, `onPointerDown` with `onPointerMove`, or a press handler with a drag cursor. `onPointerMove` alone is left, since it is usually hover tracking. So is an element with Motion's `drag`.
- `no-zoom-lock` reads the `viewport` export, `generateViewport` and a `<meta name="viewport">`, and accepts a `maximumScale` of 2 or more.
- `touch-action-on-drag` also reads Motion's `onPan` and `onPanStart`.
- `label-contains-text` reads a button or link whose children are all text with a word in it, so an icon or a symbol such as `×` is left.
- `no-hidden-live-region` reports a class that is always applied, so `cn(done && "hidden")` is left.
- `no-double-disabled` leaves the two attributes when their values differ, since one may be on while the other is off.
- `no-disabled-submit` reads `type="submit"` with a `disabled` that negates a name such as `isValid` or `isDirty`. `disabled={isSubmitting}` is left.
- `no-dead-variants` leaves `before:` and `after:` on a checkbox, radio or other input that is not a text field.
- `complete-truncation` leaves `text-ellipsis` on an `input`, which clips its own text, and on a component.
- `transition-covers-change` is for Tailwind 4. Tailwind 3 writes `scale-*`, `translate-*` and `rotate-*` as a transform, so leave the rule off there.
- `min-hit-area` reads a literal `button` or `a` whose `size-*`, or `w-*` and `h-*`, are fixed classes with no variant. It leaves one with padding, an `inset-*`, a `min-*` size or an `after:` or `before:` class, and it can't see the spacing around the target, which WCAG 2.5.8 also accepts.
- `input-autocomplete` leaves an `input` with spread props and a component such as `<Input>`.
- `stable-live-region` leaves `role="alert"` and `aria-live="assertive"`, which are announced when they are inserted, and a component.
- `descriptive-link-text` leaves a link with an `aria-label`, `aria-labelledby` or `title`, and one that holds anything besides text.
- `input-16px-on-mobile` reads `text-xs`, `text-sm` and a `text-[...]` in `px` or `rem`. It leaves a size from the project's own scale, a checkbox, radio or other input that takes no typing, and a field with a `max-*:` or `pointer-*:` size.
- `logical-properties` leaves `left-1/2`, which centers the same way in both directions, a class under `ltr:` or `rtl:` and a safe-area inset. Turn it on only for a project that ships a right-to-left language. It writes `inset-s-*` and `inset-e-*` for `left-*` and `right-*`, which need Tailwind 4.2.
- `no-w-screen` leaves an element with `fixed` or a `max-w-*`, one inside an element that clips or scrolls its overflow, and `w-screen` behind a variant.
- `origin-from-trigger` reads the `Popup` or `Content` part of a popover, menu, select, tooltip, hover card or combobox, and leaves a dialog, which opens from the center.
- `tabular-numbers` and `text-wrap` stay quiet when the element or one above it in the file already sets the style, or has classes they cannot read. They cannot see a global stylesheet, so leave them off when yours sets `text-wrap` or `font-variant-numeric`. `text-wrap` leaves text of three words or fewer.
- `no-low-level-font-settings` leaves features with no property of their own, such as `"ss01"` and `"opsz"`.
- `woff2-fonts` reads `next/font/local` only, since the fonts of an `ImageResponse` have to be `.ttf` or `.otf`.
- `smart-punctuation` leaves a quote after a digit, such as `5"`, and text inside `code`.
- `no-typed-uppercase` needs two words in capitals that are not acronyms, so `NEW` and `HTML CSS` are left.
- `unique-layout-id` leaves an element rendered behind a condition, one with a computed `layoutId` and one inside a `LayoutGroup` with an `id`.
- `keyed-presence-children` reads a ternary whose two branches are elements. A single child behind `&&` needs no key.

## Required and optional parts

`complete-composition` reads required parts from `parts`. A part that is not
listed is optional. A nested list means any one of them is enough:

```json
{
  "parts": {
    "Accordion": ["AccordionItem", "AccordionTrigger", "AccordionPanel"],
    "Dialog": [["DialogContent", "DialogPopup"]]
  }
}
```

`DialogTitle` is left out, so a dialog without one passes. The rule only
checks components imported from the primitives. It skips an element that
spreads props, renders `{children}` or has a direct child that could render
a part, since a part may come from there. That child is another component
or an expression such as a variable, a call or a component, also behind
`&&`, `||`, `??` and `?:` and inside arrays and fragments. An expression
that can only be a string, a number, `null`, `undefined` or plain HTML
still reports.

Parts written with dot notation are keyed the same way: `"Accordion.Root": ["Accordion.Item", "Accordion.Trigger", "Accordion.Panel"]`.

## The index

`index-in-sync` finds a missing component by looking for the file name, `button` or `Button`, as the label of a list item or inside a code span. The label can be bold and its case does not matter, so `InputOTP` matches `input-otp`. A path can end in its extension, such as `button.tsx`. A mention in running prose does not count. It finds a removed one only on
lines shaped like this:

```md
- Button: runs an action. `@/design-system/components/button`
```

## Existing codebases

Record the violations you already have, so only new ones fail:

```sh
OUTTRUE_BASELINE=off npx oxlint -f json . | npx outtrue-baseline lint/design-system-baseline.json
```

`OUTTRUE_BASELINE=off` makes the rules report everything, so the same command writes the file the first time and rewrites it later. Give `outtrue-baseline` the file to write instead of redirecting into it: a redirect empties the file before Oxlint has read the config that imports it.

`withBaseline` passes each rule its part of that file as the `baseline` option, on top of the options the rule already has. A JSON config can't read another file, so this needs `oxlint.config.ts` and Node 22.18 or later:

```ts
import { defineConfig } from "oxlint";
import { withBaseline } from "outtrue";
import recommended from "outtrue/configs/recommended.json" with { type: "json" };
import baseline from "./lint/design-system-baseline.json" with { type: "json" };

export default defineConfig(withBaseline({ extends: [recommended] }, baseline));
```

A rule of the `outtrue` plugin is keyed with its plugin name in the baseline file, such as `"outtrue/no-comments"`. `outtrue-baseline` writes it that way and `withBaseline` reads it.

A violation silenced with an `oxlint-disable` or `eslint-disable` comment is not counted.

A file over its count fails and so does a file under it, so the baseline only shrinks.
