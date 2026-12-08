import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/sized-next-image";

const page = (body: string, source = "next/image") =>
  `import Image from "${source}";\n\nexport default function Fixture(props: { alt: string }) {\n  return (\n    <div>\n      ${body}\n    </div>\n  );\n}\n`;

test("reports fill with no sizes", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<Image fill alt="" src="/cover.png" />\n      <Image fill={true} alt="" src="/cover.png" />',
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);

  expect(result["src/app/page.tsx"]?.slice(0, 1)).toStrictEqual([
    '<Image fill> has no sizes, so the browser assumes the image is as wide as the viewport and downloads the largest file. Add sizes with the width it renders at, such as sizes="(min-width: 768px) 50vw, 100vw".',
  ]);
});

test("reports a width far above the size the class renders", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<Image alt="" className="size-48 rounded-xl" height={1000} src="/a.png" width={1000} />\n      <Image alt="" className="w-[200px]" height={600} src="/b.png" width={1200} />',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "width={1000} is on an image that size-48 renders 192px wide, so Next serves a file up to 2000px wide for it. Set width to 192 and height to match.",
    "width={1200} is on an image that w-[200px] renders 200px wide, so Next serves a file up to 2400px wide for it. Set width to 200 and height to match.",
  ]);
});

test("leaves images it cannot size or that are already sized", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Image fill alt="" sizes="192px" src="/a.png" />',
        '<Image fill unoptimized alt="" src="/a.png" />',
        '<Image fill alt="" src="/logo.svg" />',
        '<Image fill {...props} src="/a.png" />',
        '<Image alt="" className="size-48" height={192} src="/a.png" width={192} />',
        '<Image alt="" className="size-48" height={384} src="/a.png" width={384} />',
        '<Image alt="" className="w-full" height={1000} src="/a.png" width={1000} />',
        '<Image alt="" className="w-24 md:w-48" height={1000} src="/a.png" width={1000} />',
        '<Image alt="" className="size-48" height={1000} sizes="192px" src="/a.png" width={1000} />',
        '<Image alt="" fill={false} height={192} src="/a.png" width={192} />',
        '<Image alt="" fill={props.alt === ""} src="/a.png" />',
        '<Image alt="" className={cn({ "w-24": false })} height={1000} src="/a.png" width={1000} />',
        '<Image alt="" className={cn({ "w-24": props.alt === "" })} height={1000} src="/a.png" width={1000} />',
        '<Image alt="" className={cn("rounded", props.alt ? "w-24" : "w-full")} height={1000} src="/a.png" width={1000} />',
      ].join("\n      "),
    ),
    "src/app/other.tsx": page(
      '<Image fill alt="" src="/a.png" />',
      "@/components/image",
    ),
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});
