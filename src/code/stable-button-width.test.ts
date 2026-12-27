import { expect, test } from "vitest";

import { lint, messagePage as page } from "../rules/rule.test-utils.ts";

const rule = "outtrue/stable-button-width";
const path = "src/app/page.tsx";

const swap = '{isPending ? "Saving…" : "Save"}';
const cancel = "<button>Cancel</button>";
const row = (content: string, classes = "flex") =>
  `<div className="${classes}">${content}</div>`;
const target = `<button>${swap}</button>`;

test("reports a pending label or spinner that can move a neighboring control", () => {
  expect(
    lint(rule, {
      [path]: page(
        [
          row(target + cancel),
          row(
            cancel +
              '<button>{form.isSubmitting ? <Spinner /> : "Send"}</button>',
            "flex justify-end gap-2",
          ),
          row(
            cancel + '<button>{!loading ? "Upload" : "Uploading"}</button>',
            "inline-flex justify-center",
          ),
        ].join("\n"),
      ),
    })[path],
  ).toStrictEqual([
    "Changing the pending label can move the adjacent <button>. Keep “Saving…” in the layout and stack both states in the same inline-grid cell.",
    expect.stringContaining("Keep “Send”"),
    expect.stringContaining("Keep “Uploading”"),
  ]);
});

test("leaves reserved widths, stable neighbors and unrelated state switches alone", () => {
  expect(
    lint(rule, {
      [path]: page(
        [
          ...[
            "w-24",
            "min-w-24",
            "grid",
            "inline-grid",
            "flex-1",
            "absolute",
            "size-8",
          ].map((value) =>
            row(
              target.replace("<button>", `<button className="${value}">`) +
                cancel,
            ),
          ),
          ...[
            "grid",
            "flex flex-col",
            "flex flex-wrap",
            "flex justify-between",
            "flex justify-end",
            "flex sm:flex-col",
          ].map((value) => row(target + cancel, value)),
          row(target),
          row(target + '<span className="grow" />' + cancel),
          row(target + cancel, "flex sm:justify-end"),
          row(cancel + target),
          row(target.replace("isPending", "selected") + cancel),
          row(target.replace('"Saving…"', "label") + cancel),
          row(target.replace("<button>", "<button {...props}>") + cancel),
          row(
            target + cancel.replace("<button>", '<button className="ms-auto">'),
          ),
          row("<Button>" + swap + "</Button>" + cancel),
          row('<button>{busy ? "Stop" : "Send"}</button>' + cancel),
        ].join("\n"),
      ),
    })[path],
  ).toStrictEqual([]);
});

test("checks opted-in buttons with the configured class function", () => {
  const body = `<div className={cx("flex")}><Button>${swap}</Button><Button>Cancel</Button></div>`;
  expect(
    lint(
      rule,
      { [path]: page(body) },
      { buttons: ["Button"], functions: ["cx"] },
    )[path],
  ).toStrictEqual([expect.stringContaining("adjacent <Button>")]);
});

test("a growing sibling or an auto margin anywhere in the row can absorb the change", () => {
  const result = lint(rule, {
    [path]: page(
      [
        row('<span className="flex-1" />' + target + cancel, "flex w-[800px]"),
        row('<span className="ms-auto" />' + target + cancel, "flex w-[800px]"),
        row(cancel + target + '<span className="grow" />', "flex justify-end"),
        row("<span className={props.className} />" + target + cancel),
        row(target + cancel, "flex justify-end!"),
      ].join("\n"),
    ),
  });
  expect(result[path]).toStrictEqual([]);
});
