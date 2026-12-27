import { expect, test } from "vitest";

import { lint, messagePage as page } from "../rules/rule.test-utils.ts";

const rule = "outtrue/selectable-content";
const path = "src/app/page.tsx";

const copy =
  "This paragraph contains instructions that people might want to copy and share with others.";
test("keeps reading material, code and literal addresses copyable", () => {
  expect(
    lint(rule, {
      [path]: page(
        [
          '<article className="select-none"><p>Read the guide</p></article>',
          '<pre className="select-none"><code>{source}</code></pre>',
          '<pre className="select-none">{source}</pre>',
          '<code className="select-none">bun add outtrue</code>',
          '<span class="select-none">hello@example.com</span>',
          '<div className="select-none">https://example.com</div>',
          `<p className="select-none">${copy}</p>`,
        ].join("\n"),
      ),
    })[path],
  ).toStrictEqual(
    ["article", "pre", "pre", "code", "span", "div", "p"].map(
      (tag) =>
        `select-none on <${tag}> prevents copying its text. Remove select-none or use select-text inside a nonselectable area.`,
    ),
  );
});

test("allows controls, gestures, intentional selection inside an article and uncertain classes", () => {
  expect(
    lint(rule, {
      [path]: page(
        [
          '<button><code className="select-none">Copy</code></button>',
          '<a className="select-none" href="/">hello@example.com</a>',
          '<div onPointerDown={drag}><pre className="select-none">Example</pre></div>',
          '<article className="select-none"><p className="select-text">Keep this</p></article>',
          '<article className="select-none"><code style={{userSelect:"all"}}>Keep this</code></article>',
          '<pre className={cn("select-none",props.className)}>Example</pre>',
          '<code className="select-none" {...props}>Example</code>',
          '<code className="select-none sm:select-all">Example</code>',
          '<code className="select-none" draggable>Example</code>',
          '<p className="select-none">Home</p>',
          '<article className="select-none" />',
          '<code aria-hidden="true" className="select-none">Example</code>',
          '<code className="select-none rounded-full px-3 py-1">red, {hint}blue</code>',
          '<code className="select-none whitespace-nowrap rounded-full">red, 30%, blue, 70%, green</code>',
          '<pre className="select-none">{lines.map(line => <span>{line}</span>)}</pre>',
        ].join("\n"),
      ),
    })[path],
  ).toStrictEqual([]);
});

test("uses configured class functions", () => {
  expect(
    lint(
      rule,
      {
        [path]: page(
          '<blockquote className={cx("select-none")}>Copy me</blockquote>',
        ),
      },
      { functions: ["cx"] },
    )[path],
  ).toHaveLength(1);
});

test("checks readable descendants individually when part of an article restores selection", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<article className="select-none"><p>Still blocked</p><code className="select-text">Copy</code></article>',
        '<article className="select-none"><p style={{userSelect:"all"}}>Copy</p><p>Still blocked</p></article>',
        '<article className="select-none"><><button>Play</button><p>Still blocked</p></></article>',
      ].join("\n"),
    ),
  });
  expect(result[path]).toHaveLength(3);
});

test("ignores articles containing only controls, hidden text or non-rendered expressions", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<article className="select-none">{null}{false}{true}{undefined}</article>',
        '<article className="select-none"><a href="/">Read</a><button>Play</button></article>',
        '<article className="select-none"><p hidden>No copy</p><span className="sr-only">Hidden</span></article>',
        '<article className="select-none">{<p className="select-text">Already selectable</p>}</article>',
        '<article className="select-none">{ok && <button>Play</button>}</article>',
        '<article className="select-none"><span className={props.className}>Uncertain</span></article>',
        '<article className="select-none"><Icon /></article>',
        '<pre className="select-none">{lines.map(line => <span>{line}</span>)}</pre>',
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([]);
});
