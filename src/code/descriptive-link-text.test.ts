import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/descriptive-link-text";

const page = (body: string) =>
  `export default function Fixture(props: { className?: string; message?: string }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

const message = (text: string, example = "Read the billing docs") =>
  `A link that reads "${text}" says nothing about where it goes, and screen-reader users move through a list of the page's links. Name the destination, such as "${example}".`;

test("reports a link whose whole text names no destination", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<a href="/docs">Click here</a>',
        '<Link href="/exports">Learn more</Link>',
        '<a href="/blog">{"Read more"}</a>',
        '<a href="/docs">here.</a>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    message("Click here"),
    message("Learn more", "Learn more about exports"),
    message("Read more"),
    message("here."),
  ]);
});

test("names the destination from a literal href", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<a href="https://dub.co/help/article/customer-insights" target="_blank">Learn more ↗</a>',
        '<Link href="https://app.dub.co/account/settings">click here</Link>',
        '<a href="/docs/installation#manual-setup">Read more</a>',
        "<Link href={`/guides/dark-mode`}>More</Link>",
        '<a href="mailto:support@example.com">here</a>',
        '<a href="/posts/2024">Learn more</a>',
        '<a href="#learn-more">Learn more</a>',
        '<a href="https://dub.co/help/article/what-is-a-workspace">Learn more.</a>',
        '<a href="https://dub.co/help/article/how-to-use-tags#what-are-tags">here</a>',
        '<a href="/blog/introducing-dub-partners">Read more</a>',
        '<a href="/help/article/how-long-do-i-have-to-wait-for-my-domain">Learn more</a>',
        '<a href="/about">Learn more</a>',
        '<a href="/about-us">Read more</a>',
        '<a href="/p/x7k2">Learn more</a>',
        '<a href="https://www.youtube.com/watch?v=x7k2">Learn more</a>',
        '<a href="https://github.com/acme/app/issues/new">here</a>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    message("Learn more ↗", "Learn more about customer insights"),
    message("click here", "Settings"),
    message("Read more", "Read more about manual setup"),
    message("More", "More about dark mode"),
    message("here"),
    message("Learn more"),
    message("Learn more"),
    message("Learn more.", "What is a workspace?"),
    message("here", "What are tags?"),
    message("Read more", "Read more about dub partners"),
    message("Learn more"),
    message("Learn more"),
    message("Read more"),
    message("Learn more"),
    message("Learn more"),
    message("here", "Issues"),
  ]);
});

test("reads past icons beside the text", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<Link href="/docs/exports">Learn more <ArrowRightIcon /></Link>',
        '<a href="/pricing">Learn more <ArrowUpRight className="size-4" /></a>',
        '<Link href="/changelog">Read more <svg aria-hidden="true" /></Link>',
        '<a href="/billing">Learn more{" "}<span aria-hidden="true">→</span></a>',
        '<a href="/billing">{/* icon */}Learn more <img alt="" src="/arrow.svg" /></a>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    message("Learn more", "Learn more about exports"),
    message("Learn more", "Learn more about pricing"),
    message("Read more", "Read more about changelog"),
    message("Learn more", "Learn more about billing"),
    message("Learn more", "Learn more about billing"),
  ]);
});

test("reports a component with an href and an element rendered as a link", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<LinkButton href="/changelog">Read more <svg aria-hidden="true" /></LinkButton>',
        '<ButtonLink href="https://dub.co/help">Learn more</ButtonLink>',
        '<Button variant="link" render={<a href="/pricing" />}>Learn more</Button>',
        '<TooltipTrigger render={<a href="#" />}>Learn more</TooltipTrigger>',
        '<Menu.Item render={<Link href="/settings/billing" />}>Click here</Menu.Item>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    message("Read more", "Read more about changelog"),
    message("Learn more"),
    message("Learn more", "Learn more about pricing"),
    message("Learn more"),
    message("Click here", "Billing"),
  ]);
});

test("leaves a link that names where it goes or that it cannot read", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<a href="/exports">Learn more about exports</a>',
        '<a href="/docs">Read the billing docs</a>',
        '<a href="/exports" aria-label="Learn more about exports">Learn more</a>',
        '<a href="/docs">Learn more <Avatar /></a>',
        '<a href="/docs">{props.message}</a>',
        '<a href="/docs" {...props}>Learn more</a>',
        "<button>Learn more</button>",
        "<p>Click here</p>",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves a link whose icon or other child adds to its name", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<Link href="/docs/exports">Learn more about exports <ArrowRightIcon /></Link>',
        '<Link aria-label="Learn more about billing" href="/billing">Learn more <ArrowRightIcon /></Link>',
        '<Link href="/docs">Learn more <Badge>New</Badge></Link>',
        '<Link href="/docs" {...props}>Learn more <ArrowRightIcon /></Link>',
        '<a href="/docs">Learn more<span className="sr-only"> about exports</span></a>',
        '<a href="/docs">Learn more <ExternalLinkIcon aria-label="opens in a new tab" /></a>',
        '<a href="/docs">Learn more <svg><title>about exports</title></svg></a>',
        '<a href="/docs">Learn more <img alt="about exports" src="/arrow.svg" /></a>',
        "<Button onClick={() => undefined}>More <ChevronDownIcon /></Button>",
        '<Button render={<a href="/pricing" aria-label="Learn more about pricing" />}>Learn more</Button>',
        "<Button render={<div />}>Learn more</Button>",
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves a link hidden from screen readers", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<a href="/post" aria-hidden="true" tabIndex={-1}>Read more</a>',
        '<Link href="/post" aria-hidden tabIndex={-1}>Read more</Link>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("reads an entity as the character it writes", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<a href="/docs">Click&nbsp;here</a>',
        '<a href="/docs">Learn more &rarr;</a>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    message("Click here"),
    message("Learn more →"),
  ]);
});

test("reports a link whose aria-hidden is false", () => {
  const result = lint(rule, {
    [path]: page('<a href="/docs" aria-hidden="false">Learn more</a>'),
  });

  expect(result[path]).toStrictEqual([message("Learn more")]);
});

test("takes the link elements, the texts and the icons as options", () => {
  const result = lint(
    rule,
    {
      [path]: page(
        [
          '<NavLink to="/docs/webhooks">Details</NavLink>',
          '<a href="/docs">Learn more</a>',
          '<Link href="/docs/exports">Details <Glyph name="arrow" /></Link>',
        ].join("\n      "),
      ),
    },
    { icons: "^Glyph$", links: ["NavLink", "Link"], texts: ["details"] },
  );

  expect(result[path]).toStrictEqual([
    message("Details", "Webhooks"),
    message("Details", "Exports"),
  ]);
});

test("leaves a plain a to Oxlint's anchor-ambiguous-text when links leaves it out", () => {
  const result = lint(
    rule,
    {
      [path]: page(
        [
          '<a href="/docs/exports">Learn more</a>',
          '<Button render={<a href="/pricing" />}>Learn more</Button>',
          '<Link href="/docs/exports">Learn more</Link>',
        ].join("\n      "),
      ),
    },
    { links: ["Link"] },
  );

  expect(result[path]).toStrictEqual([
    message("Learn more", "Learn more about pricing"),
    message("Learn more", "Learn more about exports"),
  ]);
});
