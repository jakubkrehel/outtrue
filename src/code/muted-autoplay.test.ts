import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/muted-autoplay";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

test("reports an autoplaying video with no muted", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      ['<video autoPlay loop src="/a.mp4" />'].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<video autoPlay> with no muted is blocked by browsers until someone interacts with the page. Add muted, and playsInline so iOS plays it in place.",
  ]);
});

test("asks only for muted when playsInline is there, and reads Solid's autoplay", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<video autoPlay loop playsInline src="/a.mp4" />',
        '<video autoplay loop src="/a.mp4" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<video autoPlay> with no muted is blocked by browsers until someone interacts with the page. Add muted.",
    "<video autoplay> with no muted is blocked by browsers until someone interacts with the page. Add muted, and playsinline so iOS plays it in place.",
  ]);
});

test("leaves a video with controls, where the person can start it", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<video autoPlay controls src="/a.mp4" />',
        '<video autoplay controls src="/a.mp4" />',
        '<video autoPlay controls={props.className !== undefined} src="/a.mp4" />',
        '<video autoPlay controls={false} src="/a.mp4" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "<video autoPlay> with no muted is blocked by browsers until someone interacts with the page. Add muted, and playsInline so iOS plays it in place.",
  ]);
});

test("leaves a muted video and what it cannot read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<video autoPlay muted />",
        "<video autoplay muted playsinline />",
        "<video autoPlay={false} />",
        "<video autoPlay muted={props.className} />",
        "<video controls />",
        "<video autoPlay {...props} />",
        "<Video autoPlay />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("distinguishes disabled autoplay from disabled muting", () => {
  const result = lint(rule, {
    "src/page.tsx": page(`
    <video autoPlay={null} />
    <video autoPlay={undefined} />
    <video autoPlay={enabled} />
    <video autoPlay muted={false} />
    <video autoplay={true} muted={null} controls={undefined} playsinline />
  `),
  });
  expect(result["src/page.tsx"]).toEqual([
    "<video autoPlay> with muted={false} is blocked by browsers until someone interacts with the page. Replace muted={false} with muted, and add playsInline so iOS plays it in place.",
    "<video autoplay> with muted={null} is blocked by browsers until someone interacts with the page. Replace muted={null} with muted.",
  ]);
});
