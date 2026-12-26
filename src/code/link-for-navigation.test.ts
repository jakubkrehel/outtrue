import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/link-for-navigation";

const page = (body: string) =>
  `import { motion } from "motion/react";\nimport { useHistory, useNavigate } from "react-router-dom";\n\nexport default function Fixture({ slug, url }: { slug: string; url: string }) {\n  const router = useRouter();\n  const navigate = useNavigate();\n  const history = useHistory();\n  const field = useRef<HTMLInputElement>(null);\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const sameTab = (element: string, call: string, link: string) =>
  `This <${element}> only calls ${call}, so it can't be opened in a new tab with Cmd-click or middle-click. Render it as a link, ${link}, styled as the button.`;

const newTab = (element: string, call: string, link: string) =>
  `This <${element}> only calls ${call}, so the reader can't copy its address or choose where it opens, as they can with a link. Render it as a link, ${link}, styled as the button.`;

test("reports a button whose click only moves to another page", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<Button onClick={() => router.push(`/${slug}/settings`)}>Settings</Button>",
        '<button type="button" onClick={() => { router.push("/settings"); }}>Settings</button>',
        '<button type="button" onClick={(event) => { event.stopPropagation(); navigate("/settings"); }}>Settings</button>',
        '<motion.button onClick={() => history.push("/inbox")} whileTap={{ scale: 0.97 }}>Inbox</motion.button>',
        '<Button onClick={() => void router.push("/billing")}>Billing</Button>',
        '<Button onClick={() => (window.location.href = "/login")}>Sign in</Button>',
        '<button type="button" onClick={function () { location.assign(url); }}>Open</button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    sameTab(
      "Button",
      "router.push(`/${slug}/settings`)",
      "<Link href={`/${slug}/settings`}>",
    ),
    sameTab("button", 'router.push("/settings")', '<Link href="/settings">'),
    sameTab("button", 'navigate("/settings")', '<Link to="/settings">'),
    sameTab("motion.button", 'history.push("/inbox")', '<Link to="/inbox">'),
    sameTab("Button", 'router.push("/billing")', '<Link href="/billing">'),
    'This <Button> only sets window.location.href = "/login", so it can\'t be opened in a new tab with Cmd-click or middle-click. Render it as a link, <a href="/login">, styled as the button.',
    sameTab("button", "location.assign(url)", "<a href={url}>"),
  ]);
});

test("reports a button that only opens a page with window.open", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Button onClick={() => window.open(`/${slug}/settings/webhooks`, "_blank")}>Add webhook</Button>',
        '<button type="button" onClick={() => window.open(url, "_blank", "noopener,noreferrer")}>Open</button>',
        '<button type="button" onClick={() => window.open(url)}>Open</button>',
        '<button type="button" onClick={() => window.open(url, "_self")}>Open</button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    newTab(
      "Button",
      'window.open(`/${slug}/settings/webhooks`, "_blank")',
      '<a href={`/${slug}/settings/webhooks`} target="_blank">',
    ),
    newTab(
      "button",
      'window.open(url, "_blank", "noopener,noreferrer")',
      '<a href={url} target="_blank" rel="noopener noreferrer">',
    ),
    newTab("button", "window.open(url)", '<a href={url} target="_blank">'),
    sameTab("button", 'window.open(url, "_self")', "<a href={url}>"),
  ]);
});

test("leaves a handler that does more than move to a page", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<Button onClick={() => { setOpen(false); router.push(url); }}>View</Button>",
        "<Button onClick={handleContinue}>Continue</Button>",
        "<Button onClick={async () => { await router.push(url); }}>Continue</Button>",
        "<Button onClick={() => router.back()}>Back</Button>",
        '<Button onClick={() => router.replace("/settings")}>Settings</Button>',
        "<Button onClick={() => navigate(-1)}>Back</Button>",
        '<Button onClick={() => navigate({ to: "/posts" })}>Posts</Button>',
        '<Button onClick={() => window.open(url, "share", "width=600,height=400")}>Share</Button>',
        "<Button onClick={(event) => router.push(event.currentTarget.value)}>Go</Button>",
        "<Button onClick={() => router.push(`/search?q=${field.current?.value}`)}>Search</Button>",
        '<Button onClick={() => track("settings")}>Settings</Button>',
        '<Button onClick={() => router.push("/logout")}>Log out</Button>',
        '<Button onClick={() => (window.location.href = "/api/auth/signin")}>Sign in</Button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a button a link can't stand in for", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        "<Button disabled={!slug} onClick={() => router.push(`/plans/${slug}`)}>Continue</Button>",
        '<Button loading={!slug} onClick={() => router.push("/plans")}>Continue</Button>',
        '<button type="submit" onClick={() => router.push("/done")}>Save</button>',
        '<form><button onClick={() => router.push("/done")}>Save</button></form>',
        '<button role="tab" type="button" onClick={() => router.push("?tab=usage")}>Usage</button>',
        '<Button asChild onClick={() => router.push("/settings")}><a>Settings</a></Button>',
        '<Button {...props} onClick={() => router.push("/settings")}>Settings</Button>',
        '<DropdownMenuItem onClick={() => router.push("/settings")}>Settings</DropdownMenuItem>',
        '<div onClick={() => router.push("/settings")}>Settings</div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a navigation with options, a reload and a button another part renders", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Button onClick={() => navigate("/settings", { replace: true })}>Settings</Button>',
        '<Button onClick={() => router.push("/settings", { scroll: false })}>Settings</Button>',
        '<Button onClick={() => history.push("/inbox", { from: "nav" })}>Inbox</Button>',
        "<Button onClick={() => (window.location.href = window.location.href)}>Try again</Button>",
        "<Button onClick={() => router.push(`${location.pathname}?tab=usage`)}>Usage</Button>",
        '<DialogClose asChild><Button onClick={() => router.push("/settings")}>Settings</Button></DialogClose>',
        '<Tooltip.Trigger render={<Button onClick={() => router.push("/settings")} />}>Settings</Tooltip.Trigger>',
        '<Button form="profile" onClick={() => router.push("/done")}>Save</Button>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("names Solid Router's link and says an assignment sets the address", () => {
  const result = lint(rule, {
    "src/app/page.tsx": [
      'import { useNavigate } from "@solidjs/router";',
      "",
      "export default function Nav(props: { page: { location: string } }) {",
      "  const navigate = useNavigate();",
      "  return (",
      "    <nav>",
      '      <button type="button" onClick={() => navigate("/settings")}>Settings</button>',
      '      <button type="button" onClick={() => navigate(props.page.location)}>Open</button>',
      '      <button type="button" onClick={() => (window.location.href = "/login")}>Sign in</button>',
      "    </nav>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    sameTab("button", 'navigate("/settings")', '<A href="/settings">'),
    sameTab(
      "button",
      "navigate(props.page.location)",
      "<A href={props.page.location}>",
    ),
    'This <button> only sets window.location.href = "/login", so it can\'t be opened in a new tab with Cmd-click or middle-click. Render it as a link, <a href="/login">, styled as the button.',
  ]);
});

test("leaves a navigate or history.push that no router import provides", () => {
  const result = lint(rule, {
    "src/app/page.tsx": [
      'import { useState } from "react";',
      "",
      "export default function Carousel({ canvas }: { canvas: { toJSON(): string } }) {",
      "  const [index, setIndex] = useState(0);",
      '  const navigate = (direction: "next" | "prev") =>',
      '    setIndex(direction === "next" ? index + 1 : index - 1);',
      "  const history = useUndoHistory();",
      "  return (",
      "    <div>",
      '      <button type="button" onClick={() => navigate("next")}>Next</button>',
      '      <button type="button" onClick={() => history.push(canvas.toJSON())}>Snapshot</button>',
      "    </div>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a location the file defines itself", () => {
  const result = lint(rule, {
    "src/app/page.tsx": [
      "export default function Fixture({ location }: { location: { href: string } }) {",
      '  return <button type="button" onClick={() => (location.href = "/x")}>Go</button>;',
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads the components option", () => {
  const code = page(
    [
      '<IconButton onClick={() => router.push("/settings")} />',
      '<Button onClick={() => router.push("/settings")}>Settings</Button>',
      '<button type="button" onClick={() => router.push("/settings")}>Settings</button>',
    ].join("\n      "),
  );
  const result = lint(
    rule,
    { "src/app/page.tsx": code },
    {
      components: ["IconButton"],
    },
  );

  expect(result["src/app/page.tsx"]).toStrictEqual([
    sameTab(
      "IconButton",
      'router.push("/settings")',
      '<Link href="/settings">',
    ),
    sameTab("button", 'router.push("/settings")', '<Link href="/settings">'),
  ]);
});

test("leaves spread arguments and destinations with click-time effects", () => {
  const result = lint(rule, {
    "src/page.tsx": page(`<button onClick={() => window.open(...args)} />
    <button onClick={() => router.push(createOrder())} />
    <button onClick={() => location.href = urls[i++]} />
    <button onClick={() => router.push(url = next)} />`),
  });
  expect(result["src/page.tsx"]).toStrictEqual([]);
});
