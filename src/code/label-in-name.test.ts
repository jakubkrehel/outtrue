import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/label-in-name";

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

test("leaves a label that differs only in spaces and text with an entity", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button aria-label="Log in">Login</button>',
        '<button aria-label="E-mail us">Email us</button>',
        '<button aria-label="Don\'t save changes">Don&apos;t save</button>',
        '<button aria-label="Don&apos;t save changes">Don’t save</button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports a Motion button or link", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<m.button aria-label="Close dialog">Dismiss</m.button>',
        '<motion.a aria-label="Pricing" href="/pricing">Plans</motion.a>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    'aria-label="Close dialog" replaces the visible text "Dismiss", so someone using voice control can\'t say what they see. Start the label with "Dismiss", or remove it.',
    'aria-label="Pricing" replaces the visible text "Plans", so someone using voice control can\'t say what they see. Start the label with "Plans", or remove it.',
  ]);
});

test("leaves a label that names nothing or may be replaced", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button aria-label="">Dismiss</button>',
        '<button aria-label=" ">Dismiss</button>',
        '<button aria-label="Close" aria-labelledby="dismiss-label">Dismiss</button>',
        '<button aria-label="Close" {...props}>Dismiss</button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a label that differs only in accents", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button aria-label="Café menu">Cafe</button>',
        '<a aria-label="Open the cafe menu" href="/menu">Café</a>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
