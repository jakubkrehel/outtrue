# AGENTS.md

This file is the single source of guidance for coding agents working in this repository. `CLAUDE.md` imports it and adds nothing but Claude Code specifics, so put repository facts here and do not maintain a second copy.

## What this repository is

`outtrue` is an npm package of lint rules that keep code on a design system. Oxlint is the default and loads it through `jsPlugins`, and an ESLint flat config with `@typescript-eslint/parser` registers the same plugin. Both use the plugin name `design-system`, so every rule is `design-system/<rule>`. The rules read Tailwind class names in JSX, in React's `className`, in props named like `iconClassName` and in the `class` of Solid, Preact and Qwik. They report the same thing under both linters.

A second plugin, `outtrue`, holds the rules that are not about a design system, in eight areas: accessibility, layout, writing, typography, colors, UI, motion and the codebase. It is the default export of `outtrue/code` and its rules are `outtrue/<rule>`, so a project turns each plugin on separately.

## Working agreement

Behavioural rules, not code conventions.

- **Change only what was named.** If a fix needs an adjacent file, helper, dependency or piece of copy, say so and stop.
- **A false positive is worse than a missed case.** A rule that reports valid code gets turned off. When a check can't tell, it stays quiet. Every fix for a false positive comes with the test that reproduces it.
- **Every message names the fix.** Say what is wrong and what to write instead, in the words of the code being linted: `16px is p-4 on the spacing scale`. An agent reads the message and corrects the code in the same run.
- **End on the result.** No "want me to…", "say the word", "happy to…". If a decision is genuinely needed, ask it in the first line, not the last.
- **Write commit and PR titles like a person.** `type: short summary`, under ~60 characters, naming the outcome. No trailing "for improved / for better / for consistency" clause.
- **PR descriptions are plain prose or nothing.** A few sentences on what changed and why. Never a bulleted dump of the commit subjects.
- **Releasing is Jakub's.** Commit, push and open PRs when asked. He merges, bumps the version and publishes.

## Commands

The package manager is **bun**.

- `bun run test` runs Vitest. Each test writes fixture files to a temporary folder and runs the real `oxlint` and `eslint` binaries over them, each in its own process and folder, with the plugin loaded from `src/plugin.ts`, so nothing is mocked. `lint`, `lintBare`, `fixed` and `both` in `rule.test-utils.ts` fail when the two linters disagree on a message, its line and column or the fixed file. `oxlint` and `eslint` run one linter, for the cases where they differ by design.
- `bun run lint` runs Oxlint and `bun run format` runs oxfmt. `bun run format:check` is what CI runs.
- `bun run typecheck` runs `tsc`.
- `bun run build` runs tsdown and writes `dist/plugin.mjs` and `dist/code.mjs`, the files the package exports.

CI runs all five on every pull request and on `main`.

## Architecture

- `src/plugin.ts` registers every rule under its file name. A test fails when a file in `src/rules/` is not registered.
- `src/rules/<rule>.ts` holds one rule and `src/rules/<rule>.test.ts` its tests.
- `src/code.ts` registers the rules of the `outtrue` plugin, which live in `src/code/<rule>.ts` with their tests beside them. The same tests cover its registration and its `code-recommended`, `code-strict`, `code-opinionated` and `code-all` configs. In the test helpers a rule of this plugin is named with its plugin, `lint("outtrue/no-comments", ...)`.
- `src/lib/elements.ts` reads JSX attributes and the classes written on one element. `writtenClasses` returns `null` when a class may come from somewhere it cannot see, and a rule that gets `null` reports nothing. `certainClasses` also returns `null` when a class sits behind a condition. Both return `null` for an element with a spread or Solid's `classList`. `styleSets` says whether a `style` sets one of a list of properties or can't be read, `isMerged` whether a part renders the element through `render` or `asChild`, and `hostTag` gives the tag of a host element, `motion.div` included, or `null` for a component. `childElements` gives the elements an element holds, or `null` when it also holds text or an expression, which `hasText` finds.
- `src/lib/ratchet.ts` exports `ratcheted`, which every rule is built with. It takes the rule's options and a function that gets `{ file, isTest, options, project, report, source }`. `isTest` is true for a test, story or fixture file, which a rule about what ships skips. `src/lib/options.ts` has the builders that declare an option once, with its schema, type and default: `list`, `string`, `number`, `boolean`, `map`, `option` for any other schema and `folders` for `primitives`. `ratcheted` adds the `baseline` and `alias` options, fills an option left unset from the shared keys of `settings["design-system"]` (`alias`, `functions`, `primitives`, `spacing`, `terms` and `theme`), leaves out a setting that does not fit the option's schema with one notice on stderr, resolves folders from the nearest `package.json` and, through `src/lib/primitives-warning.ts`, reports a primitives folder that does not exist. `src/lib/directives.ts` tells it which reports a disable comment silences in the linter it runs in. Oxlint reads `oxlint-disable` and `eslint-disable`, ESLint only `eslint-disable`.
- `src/lib/classes.ts` finds class strings in `className`, `class` and props named like `iconClassName`, in `cn`, `cva`, `clsx` and `twMerge` calls and in module constants, leaves the variant names a `cva` call selects with, and splits a class into its variant and utility. `src/lib/ast.ts` has the node helpers, `src/lib/paths.ts` the folder ones and `src/lib/imports.ts` the import ones, with `STATIC_RENDERERS`, the packages such as `next/og` and React Email whose output no stylesheet reaches. `stringOf` in `ast.ts` reads a string or JSX text with its HTML entities decoded through `src/lib/entities.ts`, because Oxlint keeps them as written and ESLint decodes them.
- `src/lib/bindings.ts` finds what a name is bound to (`bindingOf`, `constantOf`, `objectOf`), whether a local binding shadows a module one (`isShadowed`) and whether it holds a component's props (`propBinding`). `src/lib/flex.ts` reads an element's display and the element that lays it out, `src/lib/focus.ts` the focus styles written in classes and stylesheets, and `src/lib/font-size.ts` the font size a class sets on the project's type scale.
- `src/lib/copy.ts` finds the text a person reads: JSX text, attributes such as `aria-label` and the messages of `toast` calls. It leaves text in an element named for code, hands rules the same text under both linters, and `written` gives the raw text a fix edits. `src/lib/theme.ts` finds the theme stylesheets: the ones the `theme` option names, or else the one that imports `tailwindcss` nearest the linted file. It follows their imports and re-reads a file only when it changes, and `themed` caches what a rule derives from them, so a rule passes it the linted file. `src/lib/css.ts` reads a stylesheet's declarations with the selectors and at-rules around them, and `elementStyles` gives what the project's stylesheets set on an element, such as `td` or `body`, for a rule that leaves what a stylesheet already does. `src/lib/palette.ts` parses CSS colors, holds Tailwind's palette for each version and measures contrast. `src/lib/values.ts` parses colors and lengths. `src/lib/tailwind.ts` reads the installed Tailwind version, for a rule whose classes or fixes differ between versions; a rule stays quiet on a version it does not know. Its `packageVersion` reads any other package's version, such as React's.
- `configs/` holds `base`, `recommended` and `all` for `design-system`, and `code-recommended`, `code-strict`, `code-opinionated` and `code-all` for `outtrue`. Each plugin imports these files for its own `configs`, so a rule is turned on in one place. `code-recommended` holds the rules that report code that is broken, does nothing or fails WCAG 2.2 A or AA. `code-strict` lists those again with the practices that have one exact fix and rare exceptions, `code-opinionated` holds house style and is extended beside either, and a rule that reports nothing until it is configured is only in `code-all`. Every preset lists its rules in full, because `oxlint.config.ts` rejects an imported preset with a string `extends`. A test fails when `all.json` or `code-all.json` does not turn on every rule of its plugin, when `code-strict` leaves out a rule of `code-recommended` and when `code-opinionated` shares one with it.
- `src/lib/baseline.ts` exports `withBaseline`, the helper for `oxlint.config.ts` that `src/plugin.ts` re-exports.
- `baseline.mjs` is the `outtrue-baseline` binary, which turns Oxlint's JSON output into the per-file counts the `baseline` option takes.
- `OPTIONS.md` documents every option. `README.md` lists every rule in the table of its area, with the smallest preset that turns it on, and a test fails when a rule is missing there or its preset is wrong.

`tsconfig.json` sets `allowImportingTsExtensions`, so imports end in `.ts`.

## Adding a rule

1. Check Oxlint's built-in rules (`jsx-a11y`, `react`, `nextjs`, `unicorn` and the rest) and the rules already here. A rule that repeats one reports only what that one misses.
2. Write `src/rules/<rule>.ts` with `ratcheted`, and declare each option with a builder from `src/lib/options.ts`. Build on the helpers in `src/lib/`: read its exports before writing a helper, and move a helper there once a second rule needs it. A rule that tells primitives apart declares `primitives: folders("design-system")`, which the shared setting then fills.
3. Write `src/rules/<rule>.test.ts` with `lint` from `rule.test-utils.ts`. Cover what it reports, what it must leave alone and each option.
4. Register it in `src/plugin.ts` and add it to `configs/all.json`. Add it to `recommended.json` only when it is safe on a codebase that has never seen it.
5. A rule that is not about a design system goes in `src/code/` and `src/code.ts`, and in `code-all.json`. Add it to `code-recommended.json` and `code-strict.json` when it reports broken code, to `code-strict.json` alone when it is a practice with one exact fix and rare exceptions, and to `code-opinionated.json` when it is taste.
6. Add its row to its area's table in `README.md`, its options to the table in `OPTIONS.md` and an entry under Unreleased in `CHANGELOG.md`. Update the rule counts in `README.md`.

## Releasing

Move the Unreleased entries in `CHANGELOG.md` under the new version and bump `version` in `package.json`. Then `gh release create vX.Y.Z --generate-notes`. Publishing the GitHub release creates the tag and runs `release.yml`, which publishes to npm. A draft release publishes nothing.

A new rule in `recommended` or a rule that starts reporting more is a minor version while the package is below 1.0.
