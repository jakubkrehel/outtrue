import { expect, test } from "vitest";
import { lint, manifest, page } from "../rules/rule.test-utils.ts";

const path = "src/app/page.tsx";

test("transition lists cover their own target and all includes scale", () => {
  const results = lint("transition-covers-change", {
    "package.json": manifest("^4.1.0"),
    [path]: page(
      [
        '<div className="before:transition-[transform] transition-[scale] hover:scale-95"/>',
        '<div className="transition-[transform] before:hover:scale-95"/>',
        '<div className="transition-[all,transform] hover:scale-105"/>',
        '<div className="before:transition-[transform] before:hover:scale-90"/>',
      ].join("\n"),
    ),
  });
  expect(results[path]).toStrictEqual([
    expect.stringContaining(
      "before:transition-[transform] does not cover before:hover:scale-90",
    ),
  ]);
});

test("inherited object properties are not transition aliases", () => {
  expect(
    lint("valid-transition-list", {
      [path]: page('<div className="transition-[constructor]"/>'),
    })[path],
  ).toStrictEqual([]);
});

test("React preserves a live region across equivalent literal keys", () => {
  expect(
    lint("stable-live-region", {
      [path]: page(
        '{ok ? <p key="save" role="status">Saved</p> : <p key={"save"} role="status">Saving</p>}',
      ),
    })[path],
  ).toStrictEqual([]);
});

test("layout ID advice uses an available binding and ignores a logging branch", () => {
  const messages = lint("unique-layout-id", {
    [path]: page(
      [
        '{rows.map(()=><m.span layoutId="a"/>)}',
        '{Children.map(children,child=><m.span layoutId="b">{child}</m.span>)}',
        '{rows.map(row=>{if(row.debug) log(row); return <m.span key={`same`} layoutId="c"/>})}',
      ].join("\n"),
    ),
  })[path];
  expect(messages).toStrictEqual([
    expect.stringMatching(/layoutId="a".*item's key\.$/),
    expect.stringMatching(/layoutId="b".*item's key\.$/),
    expect.stringContaining("layoutId={`c-${row}`}"),
  ]);
});

test("inline formatting joins word fragments but spaces and line breaks stay distinct", () => {
  const result = lint("text-wrap", {
    [path]: page(
      "<h1>Pay<em>Pal</em> for teams</h1><h2>Pay <em>Pal</em> for teams</h2><h3>Pay<em>Pal</em><br/>for all teams</h3>",
    ),
  });
  expect(result[path]).toStrictEqual([expect.stringContaining("<h2>")]);
});
