#!/usr/bin/env node
import { writeFileSync } from "node:fs";

const RULE = /(design-system|outtrue)\((.+)\)$/;

const NOTICE =
  /does not exist, so the rules that check primitives report nothing\.|is not followed to its file\.|Lower the baseline to \d+ so it only shrinks\.$/;

let input = "";
for await (const chunk of process.stdin) {
  input += chunk;
}

const baseline = {};

for (const { code, filename, message } of JSON.parse(input).diagnostics) {
  const [, plugin, name] = RULE.exec(code ?? "") ?? [];
  const rule = plugin === "outtrue" ? `outtrue/${name}` : name;
  if (rule && !NOTICE.test(message)) {
    baseline[rule] ??= {};
    baseline[rule][filename] = (baseline[rule][filename] ?? 0) + 1;
  }
}

const sorted = (object) =>
  Object.fromEntries(
    Object.entries(object).toSorted(([a], [b]) => a.localeCompare(b)),
  );

for (const rule of Object.keys(baseline)) {
  baseline[rule] = sorted(baseline[rule]);
}

const output = `${JSON.stringify(sorted(baseline), null, 2)}\n`;
const [file] = process.argv.slice(2);

if (file) {
  writeFileSync(file, output);
} else {
  process.stdout.write(output);
}
