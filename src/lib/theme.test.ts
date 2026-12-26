import {
  chmodSync,
  renameSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { expect, test } from "vitest";

import { type Project } from "./paths.ts";
import { themed, themeFiles } from "./theme.ts";

const read = themed((sheets, _setting: boolean, unresolved) => ({
  sheets,
  unresolved,
}));

function project(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), "outtrue-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  const at: Project = {
    alias: { "@/": "src/" },
    localFolder: (entry) => entry,
    primitives: undefined,
    root,
    source: (folder) => `src/${folder}`,
  };
  return at;
}

function withProject(
  files: Record<string, string>,
  check: (at: Project) => void,
) {
  const at = project(files);
  try {
    check(at);
  } finally {
    rmSync(at.root, { force: true, recursive: true });
  }
}

test("finds the stylesheet that imports tailwindcss and lists what it imports first", () => {
  withProject(
    {
      "src/styles/globals.css":
        '@import "tailwindcss";\n@import "./tokens.css";\n',
      "src/styles/tokens.css": "@theme { --color-ink: #000; }\n",
      "src/styles/print.css": "@media print { body { color: black; } }\n",
    },
    (at) => {
      expect(read(at, undefined, false).sheets).toStrictEqual([
        "@theme { --color-ink: #000; }\n",
        '@import "tailwindcss";\n@import "./tokens.css";\n',
      ]);
    },
  );
});

test("skips dependencies, dot folders, build output and test fixtures", () => {
  withProject(
    {
      ".claude/worktrees/copy/src/app/globals.css": '@import "tailwindcss";\n',
      "dist/app.css": '@import "tailwindcss";\n',
      "node_modules/ui/styles.css": '@import "tailwindcss";\n',
      "src/app/styles.css": '@import "tailwindcss";\n@theme { --x: 1; }\n',
      "test/fixtures/app/globals.css": '@import "tailwindcss";\n',
    },
    (at) => {
      expect(read(at, undefined, false).sheets).toStrictEqual([
        '@import "tailwindcss";\n@theme { --x: 1; }\n',
      ]);
    },
  );
});

test("starts from the stylesheet that imports the one with tailwindcss", () => {
  withProject(
    {
      "src/app/globals.css":
        '@import "../styles/tailwind.css";\n@theme { --color-brand: red; }\n',
      "src/styles/tailwind.css": "@import 'tailwindcss' source(none);\n",
    },
    (at) => {
      expect(read(at, undefined, false).sheets).toStrictEqual([
        "@import 'tailwindcss' source(none);\n",
        '@import "../styles/tailwind.css";\n@theme { --color-brand: red; }\n',
      ]);
    },
  );
});

test("picks the stylesheet nearest the linted file in a monorepo", () => {
  withProject(
    {
      "apps/docs/app/globals.css": '@import "tailwindcss";\n/* docs */\n',
      "apps/web/styles/globals.css": '@import "tailwindcss";\n/* web */\n',
    },
    (at) => {
      expect(
        read(at, undefined, false, "apps/web/components/card.tsx").sheets,
      ).toStrictEqual(['@import "tailwindcss";\n/* web */\n']);

      expect(
        read(at, undefined, false, "apps/docs/app/page.tsx").sheets,
      ).toStrictEqual(['@import "tailwindcss";\n/* docs */\n']);

      expect(
        read(at, undefined, false, "packages/ui/button.tsx").sheets,
      ).toStrictEqual([]);

      expect(read(at, undefined, false).sheets).toStrictEqual([]);
    },
  );
});

test("leaves a stylesheet that imports tailwindcss only for reference", () => {
  withProject(
    {
      "src/components/editor/editor.module.css":
        '@import "tailwindcss" reference;\n.editor { @apply p-2; }\n',
      "src/styles/globals.css": '@import "tailwindcss";\n/* app */\n',
    },
    (at) => {
      expect(
        read(at, undefined, false, "src/components/editor/editor.tsx").sheets,
      ).toStrictEqual(['@import "tailwindcss";\n/* app */\n']);
    },
  );
});

test("falls back to app/globals.css when nothing imports tailwindcss", () => {
  withProject(
    {
      "src/app/globals.css": "@theme { --color-gray-100: #fff; }\n",
      "src/styles/other.css": "@theme { --color-gray-200: #eee; }\n",
    },
    (at) => {
      expect(read(at, undefined, false).sheets).toStrictEqual([
        "@theme { --color-gray-100: #fff; }\n",
      ]);
    },
  );
});

test("reads a package stylesheet and names an import it cannot find", () => {
  withProject(
    {
      "node_modules/@acme/tokens/dist/theme.css":
        "@theme { --color-brand: red; }\n",
      "node_modules/@acme/tokens/package.json": JSON.stringify({
        exports: { "./theme.css": { style: "./dist/theme.css" } },
      }),
      "node_modules/tw-animate-css/dist/tw-animate.css":
        "@utility fill-mode-* { animation-fill-mode: --value(--fill-mode-*); }\n",
      "node_modules/tw-animate-css/package.json": JSON.stringify({
        style: "./dist/tw-animate.css",
      }),
      "src/app/globals.css":
        '@import "tailwindcss";\n@import "tw-animate-css";\n@import "@acme/tokens/theme.css";\n@import "missing-package";\n@import url("https://fonts.googleapis.com/css2?family=Inter");\n/* @import "commented-out"; */\n',
    },
    (at) => {
      const { sheets, unresolved } = read(at, undefined, false);

      expect(sheets).toHaveLength(3);

      expect(sheets[0]).toContain("fill-mode-*");

      expect(sheets[1]).toContain("--color-brand");

      expect(unresolved).toStrictEqual(["missing-package"]);
    },
  );
});

test("reads the files a theme option names instead of looking", () => {
  withProject(
    {
      "src/app/globals.css": '@import "tailwindcss";\n',
      "src/styles/theme.css": "@theme { --color-ink: #000; }\n",
    },
    (at) => {
      expect(read(at, ["src/styles/theme.css"], false).sheets).toStrictEqual([
        "@theme { --color-ink: #000; }\n",
      ]);
    },
  );
});

test("refreshes automatic discovery after creating and moving an entry", () => {
  withProject({ "src/app/page.tsx": "" }, (at) => {
    const page = "src/app/page.tsx";
    const css = '@import "tailwindcss"; @theme { --spacing:8px; }';
    expect(read(at, undefined, false, page).sheets).toStrictEqual([]);
    const entry = join(at.root, "src/app/new.css");
    writeFileSync(entry, css);
    expect(read(at, undefined, false, page).sheets).toStrictEqual([css]);
    renameSync(entry, join(at.root, "src/app/moved.css"));
    expect(themeFiles(at, undefined, page)).toStrictEqual([
      "src/app/moved.css",
    ]);
    expect(read(at, undefined, false, page).sheets).toStrictEqual([css]);
  });
});

test.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
  "reports incomplete discovery and retries after access returns",
  () => {
    const css = '@import "tailwindcss"; @theme { --spacing:8px; }';
    withProject({ "src/app/new.css": css }, (at) => {
      const folder = join(at.root, "src/app");
      chmodSync(folder, 0o111);
      try {
        expect(read(at, undefined, false).unresolved).toHaveLength(1);
        expect(read(at, ["src/app/new.css"], false).sheets).toStrictEqual([
          css,
        ]);
      } finally {
        chmodSync(folder, 0o755);
      }
      expect(read(at, undefined, false)).toStrictEqual({
        sheets: [css],
        unresolved: [],
      });
    });
  },
);
