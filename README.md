<a href="https://interfaces.dev/?utm_source=outtrue">
  <img width="320" height="168" alt="interfaces.dev" src="https://ho1jr3x2dcwdu3t5.public.blob.vercel-storage.com/og-readme.png" />
</a>

Read more in [Interfaces](https://interfaces.dev/?utm_source=outtrue), the first design engineering magazine.

# outtrue

[![npm downloads](https://img.shields.io/npm/dt/outtrue)](https://www.npmjs.com/package/outtrue)

Oxlint rules that keep your code on your design system. Every error names the fix, so agents and people correct it in the same run.

The rules are written for React and Tailwind v4. The class rules read Tailwind class names and `oxlint --fix` writes v4 names. The import, component and attribute rules work with any styling. Oxlint `>=1.92.0 <2` is supported.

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

Folders are read from the nearest `package.json`, so in a monorepo linted from its root one setting covers every package:

```json
{
  "extends": ["./node_modules/outtrue/configs/recommended.json"],
  "settings": { "design-system": { "primitives": "src/components/ui" } }
}
```

That is `apps/web/src/components/ui` for `apps/web` and `apps/docs/src/components/ui` for `apps/docs`. A folder written from the repo root, such as `apps/web/src/components/ui`, still works and prints a deprecation notice once.

To adopt the rules in a codebase that already breaks them, `withBaseline` records the current violations so only new ones fail. It goes in `oxlint.config.ts`, which needs Node 22.18 or later. See [OPTIONS.md](OPTIONS.md#existing-codebases).

There are three configs. `base` has the three rules to start with, `recommended` adds twelve more and `all` turns on all twenty-four.

Current list of rules:

- `no-raw-values`: hardcoded lengths and colors in classes, attributes and inline styles. A color in a `data-*` attribute counts too, since it skips the tokens the same way.
- `layout-only-classname`: a `className` that restyles a primitive instead of placing it.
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
- `no-template-classname`: a `className` built with a template literal.
- `icon-button-label`: an icon-only button with no `aria-label`, or an empty one.
- `no-cross-surface-imports`: one part of the product importing a component from another.
- `no-reach-in-selectors`: a class that styles the inside of a primitive, such as `[&_svg]:size-4`.
- `known-tokens`: a color step the theme does not define, such as `bg-gray-150`.
- `classname-passthrough`: a primitive that accepts `className` and never applies it.
- `no-important`: the `!` modifier.
- `no-inline-style`: a fixed value in a `style` object.
- `single-export-default`: a lone function component not written as `export default function`, so each component file has one import shape. A convention rather than a rule of React, so it is only in `all`.

Every rule has options for your folders, names and exceptions. They are in [OPTIONS.md](OPTIONS.md), along with how to adopt the rules in a codebase that already breaks them.

Releases are listed in [CHANGELOG.md](CHANGELOG.md).

## License

MIT
