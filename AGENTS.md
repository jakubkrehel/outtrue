# AGENTS.md

What follows is what no check catches.

## Working agreement

- Change only what was named. If a fix needs an adjacent file, a helper, a dependency or a piece of copy, say so and stop.
- A false positive is worse than a missed case, because a rule that reports valid code gets turned off. When a rule can't tell, it stays quiet. Every fix for a false positive comes with the test that reproduces it.
- Every message says what is wrong and what to write instead, in the words of the linted code: `16px is p-4 on the spacing scale`. An agent reads it and corrects the code in the same run.
- Commit titles are `type: summary`, under 60 characters. Name the outcome, with no trailing "for better" clause. A pull request description is plain prose or nothing.
- If a decision is needed, ask it in the first line. Otherwise end on the result.
- Commit, push and open pull requests when asked. Jakub merges and releases.

## Contracts the call site doesn't show

- `writtenClasses` returns `null` when a class may come from somewhere it can't see. `certainClasses` also returns `null` when a class is conditional. The rule then reports nothing. An empty list means there are no classes.
- Read strings with `stringOf`, not `node.value`. Oxlint keeps HTML entities in JSX as written and ESLint decodes them.
- A rule built with `ratcheted` never sees Svelte or Vue markup. `markupRule` in `src/lib/template.ts` adds it. Read nodes through helpers such as `openingOf`, `attributeName` and `markupKind`, because each parser names them differently.
- Pass the linted `file` to a reader made with `themed`. The type leaves it optional. Without it a project with several themes can be read against the wrong one.
- The plugin runs on the oldest Node in `engines` and the types allow newer APIs. CI runs a single rule on that Node. A newer API such as `Object.groupBy` in any other rule passes every check and breaks for users there.

## Adding a rule

- Check Oxlint's built-in rules and the ones here first. A rule that overlaps one reports only what that one misses.
- Design-system checks go in `src/rules/` and general ones in `src/code/`.
- Broken behavior and design-system checks that are safe on a new codebase go in `recommended.json` and `strict.json`. A practice with one exact fix and rare exceptions goes in `strict.json` alone. House style goes in `opinionated.json`. A design-system check that isn't safe there or a rule that needs project options stays in `all.json` alone.
- No test notices a missing sibling `.test.ts`, missing options in `OPTIONS.md`, a missing entry under Unreleased in `CHANGELOG.md` or old rule counts in `README.md`.

## Releasing

Move the Unreleased entries in `CHANGELOG.md` under the new version, bump `version` and run `gh release create vX.Y.Z --generate-notes`. That publishes to npm.
