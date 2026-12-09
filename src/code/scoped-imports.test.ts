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

test("reports nothing with no imports listed", () => {
  expect(
    lint(rule, { "src/app/page.tsx": admin })["src/app/page.tsx"],
  ).toHaveLength(0);
});
