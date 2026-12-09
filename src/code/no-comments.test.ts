import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-comments";

test("reports line, block and JSX comments", () => {
  const result = lint(rule, {
    "src/app/page.tsx":
      "// Renders the page\nexport default function Fixture() {\n  /* the wrapper */\n  return (\n    <div>\n      {/* the title */}\n      <h1>Title</h1>\n    </div>\n  );\n}\n",
  });

  expect(result["src/app/page.tsx"]).toHaveLength(3);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    '"Renders the page" is a comment. Name things so the code reads without it',
  );
});

test("leaves directives, pragmas and license headers", () => {
  const result = lint(rule, {
    "src/app/page.tsx":
      '/*! license MIT */\n/// <reference types="node" />\n// @ts-expect-error -- the fixture has no types\nimport missing from "missing";\n\n// biome-ignore lint/style: fixture\n/* v8 ignore next */\nexport const loaded = /* @__PURE__ */ missing();\n\n// oxlint-disable-next-line no-console -- fixture\nconsole.log(loaded);\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves JSDoc types in a plain script and reports them in TypeScript", () => {
  const typed =
    '/** @type {{ name: string }} */\nexport const config = { name: "site" };\n';
  const result = lint(rule, {
    "next.config.mjs": typed,
    "src/config.ts": typed,
  });

  expect(result["next.config.mjs"]).toHaveLength(0);

  expect(result["src/config.ts"]).toHaveLength(1);
});

test("reads the jsdoc and allow options", () => {
  const result = lint(
    rule,
    {
      "src/lib/api.ts":
        "/** Formats a price. */\nexport const price = 1;\n\n// why: Safari rounds this down\nexport const width = 2;\n\n// sets the height\nexport const height = 3;\n",
    },
    { allow: ["^\\s*why:"], jsdoc: true },
  );

  expect(result["src/lib/api.ts"]).toHaveLength(1);

  expect(result["src/lib/api.ts"]?.join("\n")).toContain("sets the height");
});

test("reports a run of line comments once", () => {
  const result = lint(rule, {
    "src/app/page.tsx":
      "// Strict Mode runs this effect twice,\n// so the request is sent once.\nexport const a = 1;\n\n// another one\nexport const b = 2;\n",
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);
});

test("counts comments against the baseline", () => {
  const files = {
    "src/app/page.tsx":
      "// first\nexport const a = 1;\n// second\nexport const b = 2;\n",
  };

  expect(
    lint(rule, files, { baseline: { "src/app/page.tsx": 2 } })[
      "src/app/page.tsx"
    ],
  ).toHaveLength(0);

  expect(
    lint(rule, files, { baseline: { "src/app/page.tsx": 1 } })[
      "src/app/page.tsx"
    ],
  ).toHaveLength(2);
});
