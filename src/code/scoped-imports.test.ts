import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/scoped-imports";

const options = {
  imports: {
    "@/lib/supabase/admin": {
      allowIn: ["scripts/**", "src/app/api/cron/**", "src/lib/billing.ts"],
      message: "The service role skips RLS. Use @/lib/supabase/server.",
    },
    "node:child_process": { allowIn: ["scripts"] },
  },
};

const admin =
  'import { admin } from "@/lib/supabase/admin";\n\nexport const client = admin;\n';

test("reports the import outside the files it is allowed in", () => {
  const result = lint(
    rule,
    {
      "src/app/page.tsx": admin,
      "src/lib/supabase/query.ts":
        'import { admin } from "./admin";\nimport { spawn } from "node:child_process";\n\nexport const client = [admin, spawn];\n',
    },
    options,
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "@/lib/supabase/admin is only imported in scripts/**, src/app/api/cron/**, src/lib/billing.ts. The service role skips RLS. Use @/lib/supabase/server.",
  ]);

  expect(result["src/lib/supabase/query.ts"]).toStrictEqual([
    "./admin is only imported in scripts/**, src/app/api/cron/**, src/lib/billing.ts. The service role skips RLS. Use @/lib/supabase/server.",
    "node:child_process is only imported in scripts. Move the code that needs it there, or add this file to allowIn.",
  ]);
});

test("leaves the allowed files, type imports and other modules", () => {
  const result = lint(
    rule,
    {
      "scripts/seed.ts": admin,
      "src/app/api/cron/daily/route.ts": admin,
      "src/lib/billing.ts": admin,
      "src/app/types.ts":
        'import type { Admin } from "@/lib/supabase/admin";\nimport { server } from "@/lib/supabase/administrator";\n\nexport type Client = Admin | typeof server;\n',
    },
    options,
  );

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("leaves the files of the module itself, its tests included", () => {
  const result = lint(
    rule,
    {
      "src/lib/billing/index.ts":
        'import { charge } from "./charge";\n\nexport { charge };\n',
      "src/lib/billing/charge.ts":
        'import { client } from "@/lib/billing/client";\n\nexport const charge = client;\n',
      "src/lib/billing/client.ts": "export const client = 1;\n",
      "src/lib/supabase/admin.ts": "export const admin = 1;\n",
      "src/lib/supabase/admin.db.test.ts":
        'import { admin } from "./admin";\n\nexport const client = admin;\n',
      "src/app/page.tsx":
        'import { charge } from "@/lib/billing";\n\nexport const client = charge;\n',
    },
    {
      imports: {
        ...options.imports,
        "@/lib/billing": { allowIn: ["src/app/api/webhook/**"] },
      },
    },
  );

  expect(Object.values(result).flat()).toStrictEqual([
    "@/lib/billing is only imported in src/app/api/webhook/**. Move the code that needs it there, or add this file to allowIn.",
  ]);
});

test("reads allowIn written from the repo root of a monorepo", () => {
  const result = lint(
    rule,
    {
      "apps/web/package.json": "{}",
      "apps/web/src/lib/billing/charge.ts": admin,
      "apps/web/src/app/page.tsx": admin,
    },
    {
      imports: {
        "@/lib/supabase/admin": { allowIn: ["apps/web/src/lib/billing/**"] },
      },
    },
  );

  expect(result["apps/web/src/lib/billing/charge.ts"]).toHaveLength(0);

  expect(result["apps/web/src/app/page.tsx"]).toStrictEqual([
    "@/lib/supabase/admin is only imported in src/lib/billing/**. Move the code that needs it there, or add this file to allowIn.",
  ]);
});

test("reads allowIn written from the current folder", () => {
  const result = lint(
    rule,
    { "src/app/page.tsx": admin, "src/lib/billing/charge.ts": admin },
    {
      imports: {
        "@/lib/supabase/admin": { allowIn: ["./src/lib/billing/**"] },
      },
    },
  );

  expect(result["src/lib/billing/charge.ts"]).toHaveLength(0);

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "@/lib/supabase/admin is only imported in src/lib/billing/**. Move the code that needs it there, or add this file to allowIn.",
  ]);
});

test("says a module listed with no files must not be imported", () => {
  const result = lint(
    rule,
    { "src/app/page.tsx": admin },
    { imports: { "@/lib/supabase/admin": { allowIn: [] } } },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "@/lib/supabase/admin must not be imported anywhere. Remove the import, or add this file to allowIn.",
  ]);
});

test("reports nothing with no imports listed", () => {
  expect(
    lint(rule, { "src/app/page.tsx": admin })["src/app/page.tsx"],
  ).toHaveLength(0);
});

test("exempts a dotted module's own test but not a sibling with a longer name", () => {
  const code = 'import { x } from "./admin.server";';
  const result = lint(
    rule,
    {
      "src/lib/admin.server.test.ts": code,
      "src/lib/admin.servers.test.ts": code,
    },
    { imports: { "@/lib/admin.server": { allowIn: [] } } },
  );
  expect(result["src/lib/admin.server.test.ts"]).toStrictEqual([]);
  expect(result["src/lib/admin.servers.test.ts"]).toHaveLength(1);
});
