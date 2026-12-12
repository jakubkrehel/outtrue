import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/image-needs-name";

const page = (body: string) =>
  `import { motion } from "motion/react";\n\nexport default function Fixture(props: { children?: React.ReactNode; decorative?: boolean; role?: string; title?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const message = (tag: string, role: string) =>
  `<${tag} role="${role}"> has no name, so a screen reader announces an image without saying what it shows. Add aria-label naming what it shows, or replace role="${role}" with aria-hidden="true" when the text beside it says the same.`;

test("reports an image role with no name", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<svg role="img" viewBox="0 0 24 24"><path d="M0 0h24v24H0z" /></svg>',
        '<svg height={240} role="graphics-symbol" width={240} />',
        '<svg role="graphics-document"><desc>Monthly revenue</desc></svg>',
        '<div className="size-4 rounded-full bg-red-500" role="img" />',
        '<span role={"img"}>🎉</span>',
        '<motion.svg animate={{ opacity: 1 }} role="img" />',
        '<svg aria-hidden="false" role="img" />',
        '<svg role="img">{props.decorative && <path d="M0 0" />}</svg>',
        '<i className="icon-star" role="image" />',
        '<svg role="img"><clipPath id="clip"><rect /></clipPath><path d="M0 0" /></svg>',
        '<svg alt="Logo" role="img" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    message("svg", "img"),
    message("svg", "graphics-symbol"),
    message("svg", "graphics-document"),
    message("div", "img"),
    message("span", "img"),
    message("motion.svg", "img"),
    message("svg", "img"),
    message("svg", "img"),
    message("i", "image"),
    message("svg", "img"),
    message("svg", "img"),
  ]);
});

test("leaves an image named by an attribute or a title child", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<svg aria-label="Verified account" role="img" />',
        '<svg aria-labelledby="logo-title" role="img"><title id="logo-title">Acme</title></svg>',
        '<svg role="img" viewBox="0 0 24 24"><title>GitHub</title><path d="M0 0" /></svg>',
        '<svg role="img">{props.title && <title>{props.title}</title>}<path d="M0 0" /></svg>',
        '<svg role="img">{props.children}</svg>',
        '<svg role="img" title="Revenue chart" />',
        '<div aria-label={props.title} role="img" />',
        '<svg role="img"><LogoTitle /><path d="M0 0" /></svg>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves an image a parent part names or hides", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<AccessibleIcon label="Google"><svg role="img"><path d="M0 0" /></svg></AccessibleIcon>',
        '<AccessibleIcon.Root label="Close"><svg role="img" /></AccessibleIcon.Root>',
        '<Icon asChild label="Logo"><svg role="img" /></Icon>',
        '<Toolbar.Button aria-label="Bold" render={<svg role="graphics-symbol" />} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a hidden image and what it cannot read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<svg aria-hidden="true" role="graphics-symbol" />',
        '<svg aria-hidden={props.decorative} role="img" />',
        '<div aria-hidden="true"><svg role="img" /></div>',
        '<div hidden><span role="img">🎉</span></div>',
        '<svg role="img" {...props} />',
        "<svg role={props.role} />",
        '<svg role="presentation img" />',
        '<img role="img" src="/a.png" />',
        '<object data="/a.svg" role="img" />',
        '<Logo role="img" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});
