import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-dynamic-layout";

const reads =
  'import { cookies, headers as requestHeaders } from "next/headers";\nimport { getCurrentUser } from "@/lib/auth";\n\nexport default async function Layout() {\n  const store = await cookies();\n  const user = await getCurrentUser();\n  return [store, requestHeaders, user];\n}\n';

test("reports request data read in a layout", () => {
  const result = lint(
    rule,
    {
      "src/app/layout.tsx": reads.replace(
        "requestHeaders, user",
        "await requestHeaders(), user",
      ),
    },
    { functions: ["getCurrentUser"] },
  );

  expect(result["src/app/layout.tsx"]).toStrictEqual([
    "cookies() in a layout reads the request, so every page under it renders per request and navigation waits for it. Read it in the page or component that needs it.",
    "getCurrentUser() in a layout reads the request, so every page under it renders per request and navigation waits for it. Read it in the page or component that needs it.",
    "headers() in a layout reads the request, so every page under it renders per request and navigation waits for it. Read it in the page or component that needs it.",
  ]);
});

test("leaves pages, and a cookies function that is not Next's", () => {
  const result = lint(rule, {
    "src/app/page.tsx": reads,
    "src/app/account/layout.tsx":
      'import { cookies } from "@/lib/consent";\n\nexport default function Layout() {\n  return cookies();\n}\n',
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});
