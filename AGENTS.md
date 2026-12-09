# AGENTS.md

This file is the single source of guidance for coding agents working in this repository. `CLAUDE.md` imports it and adds nothing but Claude Code specifics, so put repository facts here and do not maintain a second copy.

## What this repository is

`outtrue` is an npm package of lint rules that keep code on a design system. Oxlint is the default and loads it through `jsPlugins`, and an ESLint flat config with `@typescript-eslint/parser` registers the same plugin. Both use the plugin name `design-system`, so every rule is `design-system/<rule>`. The rules read Tailwind class names in JSX, in React's `className` and in the `class` of Solid, Preact and Qwik. They report the same thing under both linters.

A second plugin, `outtrue`, holds the rules that are not about a design system: comments, imports, motion, accessibility, type, Next.js and copy. It is the default export of `outtrue/code` and its rules are `outtrue/<rule>`, so a project turns each plugin on separately.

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
- `src/code.ts` registers the rules of the `outtrue` plugin, which live in `src/code/<rule>.ts` with their tests beside them. The same tests cover its registration and its `code-recommended`, `code-strict` and `code-all` configs. In the test helpers a rule of this plugin is named with its plugin, `lint("outtrue/no-comments", ...)`.
- `src/lib/elements.ts` reads JSX attributes and the classes written on one element. `writtenClasses` returns `null` when a class may come from somewhere it cannot see, and a rule that gets `null` reports nothing. `certainClasses` also returns `null` when a class sits behind a condition.
- `src/lib/ratchet.ts` exports `ratcheted`, which every rule is built with. It takes the rule's options and a function that gets `{ file, options, project, report, source }`. `src/lib/options.ts` has the builders that declare an option once, with its schema, type and default: `list`, `string`, `number`, `boolean`, `map`, `option` for any other schema and `folders` for `primitives`. `ratcheted` adds the `baseline` and `alias` options, fills an option left unset from `settings["design-system"]`, resolves folders from the nearest `package.json` and, through `src/lib/primitives-warning.ts`, reports a primitives folder that does not exist. `src/lib/directives.ts` tells it which reports a disable comment silences in the linter it runs in. Oxlint reads `oxlint-disable` and `eslint-disable`, ESLint only `eslint-disable`.
- `src/lib/classes.ts` finds class strings in `className` and `class`, in `cn`, `cva`, `clsx` and `twMerge` calls and in module constants, and splits a class into its variant and utility. `src/lib/ast.ts` has the node helpers, `src/lib/paths.ts` the folder ones and `src/lib/imports.ts` the import ones.
- `src/lib/copy.ts` finds the text a person reads, in JSX text and in attributes such as `aria-label`. `src/lib/theme.ts` reads the theme stylesheets and what they import, and re-reads a file only when it changes. `src/lib/values.ts` parses colors and lengths.
- `configs/` holds `base`, `recommended` and `all` for `design-system`, and `code-recommended`, `code-strict` and `code-all` for `outtrue`. Each plugin imports these files for its own `configs`, so a rule is turned on in one place. `code-strict` holds the rules that ask for a change of habit and is extended beside `code-recommended`. A test fails when `all.json` or `code-all.json` does not turn on every rule of its plugin.
- `src/lib/baseline.ts` exports `withBaseline`, the helper for `oxlint.config.ts` that `src/plugin.ts` re-exports.
- `baseline.mjs` is the `outtrue-baseline` binary, which turns Oxlint's JSON output into the per-file counts the `baseline` option takes.
- `OPTIONS.md` documents every option. `README.md` lists every rule in one line each.

`tsconfig.json` sets `allowImportingTsExtensions`, so imports end in `.ts`.

## Adding a rule

1. Write `src/rules/<rule>.ts` with `ratcheted`, and declare each option with a builder from `src/lib/options.ts`. A rule that tells primitives apart declares `primitives: folders("design-system")`, which the shared setting then fills.
2. Write `src/rules/<rule>.test.ts` with `lint` from `rule.test-utils.ts`. Cover what it reports, what it must leave alone and each option.
3. Register it in `src/plugin.ts` and add it to `configs/all.json`. Add it to `recommended.json` only when it is safe on a codebase that has never seen it.
4. A rule that is not about a design system goes in `src/code/` and `src/code.ts`, with `code-all.json` and `code-recommended.json` in place of the configs above, or `code-strict.json` when the rule is sound but opinionated.
5. Add its line to the list in `README.md`, its options to the table in `OPTIONS.md` and an entry under Unreleased in `CHANGELOG.md`. Update the rule counts in `README.md`.

## Releasing

Move the Unreleased entries in `CHANGELOG.md` under the new version and bump `version` in `package.json`. Then `gh release create vX.Y.Z --generate-notes`. Publishing the GitHub release creates the tag and runs `release.yml`, which publishes to npm. A draft release publishes nothing.

A new rule in `recommended` or a rule that starts reporting more is a minor version while the package is below 1.0.
