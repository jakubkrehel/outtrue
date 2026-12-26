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
    '<Image fill> has no sizes, so the browser assumes the image is as wide as the viewport and downloads a file that wide. Add sizes with the width it renders at, such as sizes="(min-width: 768px) 50vw, 100vw".',
  ]);
});

test("reports a width far above the size the class renders", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Image alt="" className="size-48 rounded-xl" height={1000} src="/a.png" width={1000} />',
        '<Image alt="" className="w-[200px]" height={600} src="/b.png" width={1200} />',
        '<Image alt="" className="h-8 w-auto" height={320} src="/logo.png" width={1200} />',
        '<Image alt="" className="w-48" height={props.alt.length} src="/c.png" width={1000} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "width={1000} is on an image that size-48 renders 192px wide, so Next serves a file up to 2000px wide for it. Set width to 192 and height to 192.",
    "width={1200} is on an image that w-[200px] renders 200px wide, so Next serves a file up to 2400px wide for it. Set width to 200 and height to 100.",
    "width={1200} is on an image that h-8 w-auto renders 120px wide, so Next serves a file up to 2400px wide for it. Set width to 120 and height to 32.",
    "width={1000} is on an image that w-48 renders 192px wide, so Next serves a file up to 2000px wide for it. Set width to 192 and height to match.",
  ]);
});

test("counts the part of the image a fixed box crops away", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Image alt="" className="h-32 w-48 rounded object-cover" height={630} src="/og.png" width={1200} />',
        '<Image alt="" className="size-12 rounded-full object-cover" height={225} src="/a.jpg" width={400} />',
        '<Image alt="" className="size-48 object-cover" height={250} src="/b.jpg" width={1000} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "width={1200} is on an image that h-32 w-48 renders at most 244px wide, so Next serves a file up to 2400px wide for it. Set width to 244 and height to 128.",
    "width={400} is on an image that size-12 renders at most 86px wide, so Next serves a file up to 800px wide for it. Set width to 86 and height to 48.",
  ]);
});

test("leaves an image Next serves as it is", () => {
  const result = lint(rule, {
    "src/app/page.tsx":
      'import Image from "next/image";\nimport logo from "./logo.svg";\n\nexport default function Fixture(props: { code: string }) {\n  return (\n    <div>\n      <Image fill alt="" src={logo} />\n      <Image fill alt="" src={`/flags/${props.code}.svg`} />\n      <Image fill alt="" src="/logo.svg?v=2" />\n      <Image fill alt="" src="data:image/png;base64,iVBORw0KGgo=" />\n      <Image fill alt="" src={`data:image/svg+xml,${props.code}`} />\n      <Image alt="" className="size-8" height={400} src={logo} width={400} />\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves every image of an app whose next.config turns optimization off", () => {
  const body =
    '<Image fill alt="" src="/cover.png" />\n      <Image alt="" className="size-48" height={1000} src="/a.png" width={1000} />';
  const result = lint(rule, {
    "apps/docs/next.config.mjs":
      'export default { output: "export", images: { unoptimized: true } };\n',
    "apps/docs/src/app/page.tsx": page(body),
    "apps/web/next.config.mjs":
      "export default { images: { unoptimized: false } };\n",
    "apps/web/src/app/page.tsx": page(body),
  });

  expect(result["apps/docs/src/app/page.tsx"]).toHaveLength(0);
  expect(result["apps/web/src/app/page.tsx"]).toHaveLength(2);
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
        '<Image alt="" className="aspect-square w-48 object-cover" height={250} src="/a.png" width={1000} />',
        '<Image alt="" className="h-full w-48 object-cover" height={250} src="/a.png" width={1000} />',
        '<Image alt="" className="size-48 object-cover" src="/a.png" width={1000} />',
        '<Image alt="" className="size-48 transition-transform hover:scale-150" height={1000} src="/a.png" width={1000} />',
        '<Image alt="" className="h-8" height={320} src="/logo.png" width={1200} />',
      ].join("\n      "),
    ),
    "src/app/other.tsx": page(
      '<Image fill alt="" src="/a.png" />',
      "@/components/image",
    ),
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});

const filled = (fix: string) =>
  `<Image fill> has no sizes, so the browser assumes the image is as wide as the viewport and downloads a file that wide. ${fix}`;

test("names the width of a fixed box that a fill image fills", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div className="relative size-32"><Image fill alt="" src="/a.png" /></div>',
        '<div className="absolute h-[180px] w-[240px]"><Image fill alt="" src="/b.png" /></div>',
        '<div className="relative w-32 md:w-64"><Image fill alt="" src="/c.png" /></div>',
        '<div className="size-32"><Image fill alt="" src="/d.png" /></div>',
      ].join("\n      "),
    ),
  });
  const example =
    'Add sizes with the width it renders at, such as sizes="(min-width: 768px) 50vw, 100vw".';

  expect(result["src/app/page.tsx"]).toStrictEqual([
    filled('Add sizes="128px", the width of the box it fills.'),
    filled('Add sizes="240px", the width of the box it fills.'),
    filled(example),
    filled(example),
  ]);
});

test("leaves an image whose style sets the size it renders at", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Image alt="" className="size-48" height={1000} src="/a.png" style={{ width: "100%", height: "auto" }} width={1000} />',
        '<Image alt="" className="size-48" height={1000} src="/b.png" style={{ maxWidth: "100%" }} width={1000} />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    "width={1000} is on an image that size-48 renders 192px wide, so Next serves a file up to 2000px wide for it. Set width to 192 and height to 192.",
  ]);
});

test("leaves a component parameter shadowing the import", () => {
  const path = "src/app/page.tsx";
  expect(
    lint(rule, {
      [path]:
        'import Image from "next/image"; function Map({Image}) { return <Image fill src="/a.png" />; }',
    })[path],
  ).toStrictEqual([]);
});
