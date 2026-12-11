import { expect, test } from "vitest";

import { lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/no-hand-built-plurals";

const page = (body: string) =>
  `import { toast } from "sonner";\n\nexport default function Fixture({ count, n, option, sources, step, total }: { count: number; n: number; option: { months: number }; sources: string[]; step: number; total: number }) {\n  return (\n    <section>\n      ${body}\n    </section>\n  );\n}\n`;

const path = "src/app/page.tsx";

const message = (
  written: string,
  example: string,
  counted: string,
  zero = false,
) =>
  `${written} builds the plural by hand${zero ? " and gives 0 the singular" : ""}, and many languages have more than two plural forms. Write one message with a plural argument${example}, or pick the form with new Intl.PluralRules(locale).select(${counted}).`;

test("reports a plural picked by comparing a count with 1", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<p>{count} file{count === 1 ? "" : "s"}</p>',
        '<span>{option.months} {option.months === 1 ? "month" : "months"}</span>',
        '<p>{total} {1 !== total ? "matches" : "match"}</p>',
        '<Avatar aria-label={`${n} ${n === 1 ? "person" : "people"}`} />',
        '<p>{n === 1 ? "This file is" : "These files are"} shared</p>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    message(
      'count === 1 ? "" : "s"',
      ", such as {count, plural, one {file} other {files}}",
      "count",
    ),
    message(
      'option.months === 1 ? "month" : "months"',
      ", such as {months, plural, one {month} other {months}}",
      "option.months",
    ),
    message(
      '1 !== total ? "matches" : "match"',
      ", such as {total, plural, one {match} other {matches}}",
      "total",
    ),
    message(
      'n === 1 ? "person" : "people"',
      ", such as {n, plural, one {person} other {people}}",
      "n",
    ),
    message(
      'n === 1 ? "This file is" : "These files are"',
      ", such as {n, plural, one {This file is} other {These files are}}",
      "n",
    ),
  ]);
});

test("reads the word a suffix belongs to across a line break", () => {
  const result = lint(rule, {
    [path]: page(
      [
        "<p>",
        "        {count} user",
        '        {count === 1 ? "" : "s"}',
        "      </p>",
        '      <p>{count} item {count === 1 ? "" : "s"}</p>',
      ].join("\n"),
    ),
  });

  expect(result[path]).toStrictEqual([
    message(
      'count === 1 ? "" : "s"',
      ", such as {count, plural, one {user} other {users}}",
      "count",
    ),
    message('count === 1 ? "" : "s"', "", "count"),
  ]);
});

test("says when the comparison gives 0 the singular", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<p>Used {sources.length} source{sources.length > 1 ? "s" : ""}</p>',
        '<p>{count <= 1 ? "entry" : "entries"}</p>',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toStrictEqual([
    message(
      'sources.length > 1 ? "s" : ""',
      ", such as {count, plural, one {source} other {sources}}",
      "sources.length",
      true,
    ),
    message(
      'count <= 1 ? "entry" : "entries"',
      ", such as {count, plural, one {entry} other {entries}}",
      "count",
      true,
    ),
  ]);
});

test("reports a plural in a toast", () => {
  const result = lint(rule, {
    "src/lib/notify.ts": [
      'import { toast } from "sonner";',
      "",
      "export function added(n: number) {",
      '  toast.success(`${n} ${n === 1 ? "registry" : "registries"} added`);',
      '  toast("Deleted", { description: `${n} file${n === 1 ? "" : "s"} removed` });',
      "}",
      "",
    ].join("\n"),
  });

  expect(result["src/lib/notify.ts"]).toStrictEqual([
    message(
      'n === 1 ? "registry" : "registries"',
      ", such as {n, plural, one {registry} other {registries}}",
      "n",
    ),
    message(
      'n === 1 ? "" : "s"',
      ", such as {n, plural, one {file} other {files}}",
      "n",
    ),
  ]);
});

test("leaves a choice that is not a plural, or not compared with 1", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<Button>{step === 1 ? "Cancel" : "Back"}</Button>',
        '<p>{count === 0 ? "No files" : `${count} files`}</p>',
        '<p>{count > 0 ? "files" : "file"}</p>',
        '<p>{count === 2 ? "pair" : "pairs"}</p>',
        '<p>{n === 1 ? "a" : "as"}</p>',
        '<input inputMode={count === 1 ? "numeric" : "decimal"} />',
      ].join("\n      "),
    ),
  });

  expect(result[path]).toHaveLength(0);
});

test("leaves a plural that is not shown as copy here", () => {
  const result = lint(rule, {
    [path]: page(
      [
        '<Icon name={count === 1 ? "user" : "users"} />',
        '<p>{format(count === 1 ? "day" : "days")}</p>',
        '<p>{labels[count === 1 ? "file" : "files"]}</p>',
        '<p style={{ content: count === 1 ? "item" : "items" }} />',
      ].join("\n      "),
    ),
    "scripts/report.ts": [
      "export function summary(count: number) {",
      '  console.log(`${count} file${count === 1 ? "" : "s"} written`);',
      '  const label = count === 1 ? "file" : "files";',
      '  return count === 1 ? "registry" : "registries";',
      "}",
      "",
    ].join("\n"),
  });

  expect(Object.values(result).flat()).toHaveLength(0);
});

test("leaves a form picked by Intl.PluralRules", () => {
  const result = lint(rule, {
    [path]: page(
      '<p>{new Intl.PluralRules("en-US").select(count) === "one" ? "file" : "files"}</p>',
    ),
  });

  expect(result[path]).toHaveLength(0);
});
