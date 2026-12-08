import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/label-contains-text";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports a label that drops the visible text", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      ['<button aria-label="Close dialog">Dismiss</button>'].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    'aria-label="Close dialog" replaces the visible text "Dismiss", so someone using voice control can\'t say what they see. Start the label with "Dismiss", or remove it.',
  ]);
});

test("leaves a label that holds the text, symbols and what it cannot read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button aria-label="Dismiss notification">Dismiss</button>',
        '<button aria-label="Close">×</button>',
        '<button aria-label="Close"><Icon /></button>',
        "<button aria-label={props.className}>Dismiss</button>",
        '<Button aria-label="Close">Dismiss</Button>',
        '<a aria-label="Read more about pricing" href="/pricing">Read more…</a>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
