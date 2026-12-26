import { expect, test } from "vitest";

import { lint, page } from "../rules/rule.test-utils.ts";

const rule = "outtrue/aria-label-needs-role";

const unnamed = (name: string, element: string, fix: string) =>
  `${name} on a <${element}> with no role is not announced, since a generic element takes no name. ${fix}`;

const group =
  'Add a role such as role="group", or use an element that has one.';

const image = 'It holds no text, so add role="img".';

test("reports a name on a div or span with no role", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div aria-label="Filters">\n        <p>Size</p>\n      </div>',
        '<span aria-labelledby="title">{props.className}</span>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    unnamed("aria-label", "div", group),
    unnamed("aria-labelledby", "span", group),
  ]);
});

test("asks for role=img on an element that holds no text", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<span aria-label="Unread" className="size-2 rounded-full" />',
        '<div aria-label="Reminder set">\n        <IconClock className="size-3" />\n      </div>',
        '<div aria-label="Unread">\n        <span className="size-2.5 rounded-full" />\n      </div>',
        '<span aria-label="Rated 4 of 5">★★★★☆</span>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    unnamed("aria-label", "span", image),
    unnamed("aria-label", "div", image),
    unnamed("aria-label", "div", image),
    unnamed("aria-label", "span", image),
  ]);
});

test("asks to move the label into the text an element already reads", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<span aria-label="2541 items in collection">2541 items</span>',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    'aria-label on a <span> with no role is not announced, so a screen reader reads its text "2541 items" instead. Put the label in the text, wrapping words only a screen reader needs in sr-only, and remove aria-label.',
  ]);
});

test("asks for a button on an element that handles clicks", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      '<div aria-label="Close" onClick={() => props.className} />',
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    unnamed(
      "aria-label",
      "div",
      "It handles clicks, so use a <button>, which takes the label as its name.",
    ),
  ]);
});

test("reports a Motion div or span", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<m.span aria-label="Unread" className="size-2" />',
        '<motion.div aria-label="Plans" role="group" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toStrictEqual([
    unnamed("aria-label", "m.span", image),
  ]);
});

test("leaves elements with a role and what it cannot read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div role="group" aria-label="Filters" />',
        '<div {...props} aria-label="Filters" />',
        '<nav aria-label="Main" />',
        '<Box aria-label="Filters" />',
        '<button aria-label="Close" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves an element a component renders, which may give it a role", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<Menu.Item render={<div aria-label="Copy link" />} />',
        '<Dialog.Close nativeButton={false} render={<span aria-label="Close" />} />',
        '<Dialog.Close nativeButton={false} render={<m.div aria-label="Close expanded view" />} />',
        '<Dialog.Content asChild>\n        <div aria-label="Settings" />\n      </Dialog.Content>',
        '<Menu.Item render={linked ? <a href="/share" /> : <div aria-label="Share" />} />',
        '<Popover.Trigger asChild>\n        {open && <span aria-label="Close menu" />}\n      </Popover.Trigger>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a name that a button, link or heading reads from its content", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<button type="button">\n        <span aria-label="Close">×</span>\n      </button>',
        '<a href="/github">\n        <span aria-label="GitHub" className="size-4" />\n      </a>',
        '<Link href="/docs">\n        <span aria-label="Docs" />\n      </Link>',
        '<Button>\n        <span aria-label="Close">×</span>\n      </Button>',
        '<h2>\n        <span aria-label="Chapter one">Ch. 1</span>\n      </h2>',
        '<div role="tab">\n        <span aria-label="Settings" />\n      </div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves an element that can take focus, where the name is read", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div aria-label="Code sample" tabIndex={0}>{props.className}</div>',
        '<div aria-label="Message" contentEditable />',
        '<div aria-label="Transcript" className="max-h-64 overflow-y-auto">{props.className}</div>',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves a hidden element and an empty name", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div aria-hidden="true" aria-label="Decoration" />',
        '<div aria-label="" />',
        "<span aria-label={undefined} />",
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads a name written as an entity for a space as empty in both linters", () => {
  const result = lint(rule, {
    "src/app/page.tsx": page(
      [
        '<div aria-label="&nbsp;">\n        <p>Size</p>\n      </div>',
        '<span aria-label="&#32;" />',
      ].join("\n      "),
    ),
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads the first role token and leaves potentially scrollable labels alone", () => {
  const path = "src/app/page.tsx";
  const code = page(`
    <div role=" button "><span aria-label="Save">S</span></div>
    <div role="button link"><span aria-label="Open">O</span></div>
    <div role="group button"><span aria-label="Close">C</span></div>
    <div aria-label="Settings" classList={{"overflow-auto": true}} />
    <div aria-label="Settings" className={cx(cx("overflow-auto"))} />
  `);
  expect(lint(rule, { [path]: code }, {}, { functions: ["cx"] })[path]).toEqual(
    [expect.stringContaining('text "C"')],
  );
});
