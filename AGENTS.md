# AGENTS.md

This file is the single source of guidance for coding agents working in this repository. `CLAUDE.md` imports it and adds nothing but Claude Code specifics, so put repository facts here and do not maintain a second copy.

## What this repository is

Outtrue is one npm package and one plugin for Oxlint and ESLint. Both load `outtrue` and use the same `outtrue/<rule>` IDs. Oxlint uses `jsPlugins`. ESLint uses a flat config with `@typescript-eslint/parser`. The rules read Tailwind classes in JSX, including `className`, slot props like `iconClassName` and the `class` of Solid, Preact and Qwik.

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
- `bun run build` runs tsdown and writes the single entry point `dist/plugin.mjs`.

CI runs all five on every pull request and on `main`.

## Architecture

- `src/plugin.ts` registers every rule under its file name. Design-system rules live in `src/rules/` and general rules in `src/code/`. Each rule has a matching `.test.ts` beside it. Both groups share one namespace. Test helpers accept a bare name or a full ID like `outtrue/no-comments`.
- `src/lib/elements.ts` reads JSX attributes and the classes written on one element. `writtenClasses` returns `null` when a class may come from somewhere it cannot see, and a rule that gets `null` reports nothing. `certainClasses` also returns `null` when a class sits behind a condition. Both return `null` for an element with a spread or Solid's `classList`. `styleSets` says whether a `style` sets one of a list of properties or can't be read, `isMerged` whether a part renders the element through `render` or `asChild`, and `hostTag` gives the tag of a host element, `motion.div` included, or `null` for a component. `childElements` gives the elements an element holds, or `null` when it also holds text or an expression, which `hasText` finds.
- `src/lib/ratchet.ts` exports `ratcheted`, which every rule is built with. It takes the rule's options and a function that gets `{ file, isTest, options, project, report, source }`. `isTest` is true for a test, story or fixture file, which a rule about what ships skips. `src/lib/options.ts` has the builders that declare an option once, with its schema, type and default: `list`, `string`, `number`, `boolean`, `map`, `option` for any other schema and `folders` for `primitives`. `ratcheted` adds the `baseline` and `alias` options, fills an option left unset from the shared keys of `settings.outtrue` (`alias`, `functions`, `primitives`, `spacing`, `terms` and `theme`), leaves out a setting that does not fit the option's schema with one notice on stderr, resolves folders from the nearest `package.json` and, through `src/lib/primitives-warning.ts`, reports an explicitly configured primitives folder that does not exist. Rules that depend on a missing default primitives folder stay quiet. `src/lib/directives.ts` tells it which reports a disable comment silences in the linter it runs in. Oxlint reads `oxlint-disable` and `eslint-disable`, ESLint only `eslint-disable`.
- `src/lib/classes.ts` finds class strings in `className`, `class` and props named like `iconClassName`, in `cn`, `cva`, `clsx` and `twMerge` calls and in module constants, leaves the variant names a `cva` call selects with, and splits a class into its variant and utility. `src/lib/ast.ts` has the node helpers, `src/lib/paths.ts` the folder ones and `src/lib/imports.ts` the import ones, with `STATIC_RENDERERS`, the packages such as `next/og` and React Email whose output no stylesheet reaches. `stringOf` in `ast.ts` reads a string or JSX text with its HTML entities decoded through `src/lib/entities.ts`, because Oxlint keeps them as written and ESLint decodes them.
- `src/lib/bindings.ts` finds what a name is bound to (`bindingOf`, `constantOf`, `objectOf`), whether a local binding shadows a module one (`isShadowed`) and whether it holds a component's props (`propBinding`). `src/lib/flex.ts` reads an element's display and the element that lays it out, `src/lib/focus.ts` the focus styles written in classes and stylesheets, and `src/lib/font-size.ts` the font size a class sets on the project's type scale.
- `src/lib/copy.ts` finds the text a person reads: JSX text, attributes such as `aria-label` and the messages of `toast` calls. It leaves text in an element named for code, hands rules the same text under both linters, and `written` gives the raw text a fix edits. `src/lib/theme.ts` finds the theme stylesheets: the ones the `theme` option names, or else the one that imports `tailwindcss` nearest the linted file. It follows their imports and re-reads a file only when it changes, and `themed` caches what a rule derives from them, so a rule passes it the linted file. `src/lib/css.ts` reads a stylesheet's declarations with the selectors and at-rules around them, and `elementStyles` gives what the project's stylesheets set on an element, such as `td` or `body`, for a rule that leaves what a stylesheet already does. `src/lib/palette.ts` parses CSS colors, holds Tailwind's palette for each version and measures contrast. `src/lib/values.ts` parses colors and lengths. `src/lib/tailwind.ts` reads the installed Tailwind version, for a rule whose classes or fixes differ between versions; a rule stays quiet on a version it does not know. Its `packageVersion` reads any other package's version, such as React's.
- `configs/` defines four presets for both linters. `strict` includes all of `recommended`. `recommended` includes design-system checks. `opinionated` is an optional addition to either preset. `all` includes every rule. List rules in full because `oxlint.config.ts` rejects imported presets with a string `extends`. Tests check registration, preset membership, namespace and docs.
- `src/lib/baseline.ts` exports `withBaseline`, the helper for `oxlint.config.ts` that `src/plugin.ts` re-exports.
- `baseline.mjs` is the `outtrue-baseline` binary, which turns Oxlint's JSON output into the per-file counts the `baseline` option takes.
- `OPTIONS.md` documents every option. `README.md` lists every rule in the table of its area, with the smallest preset that turns it on, and a test fails when a rule is missing there or its preset is wrong.

`tsconfig.json` sets `allowImportingTsExtensions`, so imports end in `.ts`.

## Adding a rule

1. Check Oxlint's built-in rules (`jsx-a11y`, `react`, `nextjs`, `unicorn` and the rest) and the rules already here. A rule that repeats one reports only what that one misses.
2. Write the rule in `src/code/` for general checks or `src/rules/` for design-system checks. Use `ratcheted` and the option builders in `src/lib/options.ts`. Check shared helpers in `src/lib/` before adding one. Move helpers there when a second rule needs them. A rule that tells primitives apart declares `primitives: folders("design-system")`.
3. Test reports, exceptions and each option in a sibling `<rule>.test.ts` using `lint` from `src/rules/rule.test-utils.ts`.
4. Register the rule in `src/plugin.ts` and `configs/all.json`. Add design-system checks to both `recommended.json` and `strict.json` when safe on a new codebase.
5. For general rules, add broken behavior to both `recommended.json` and `strict.json`, practices with one exact fix and rare exceptions to `strict.json` alone, and house style to `opinionated.json`. Leave rules that require project options in `all.json` alone.
6. Add its row to its area's table in `README.md`, its options to the table in `OPTIONS.md` and an entry under Unreleased in `CHANGELOG.md`. Update the rule counts in `README.md`.

## Releasing

Move the Unreleased entries in `CHANGELOG.md` under the new version and bump `version` in `package.json`. Then `gh release create vX.Y.Z --generate-notes`. Publishing the GitHub release creates the tag and runs `release.yml`, which publishes to npm. A draft release publishes nothing.

A new rule in `recommended` or a rule that starts reporting more is a minor version while the package is below 1.0.
