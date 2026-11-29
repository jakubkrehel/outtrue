#!/usr/bin/env node
import { writeFileSync } from "node:fs";

const RULE = /design-system\((.+)\)$/;

// What the plugin says about the config or the baseline itself, which is not a violation to count.
const NOTICE =
  /does not exist, so the rules that check primitives report nothing\.|is written from the repo root, which is deprecated\.|Lower the baseline to \d+ so it only shrinks\.$/;

let input = "";
for await (const chunk of process.stdin) {
  input += chunk;
}

const baseline = {};

for (const { code, filename, message } of JSON.parse(input).diagnostics) {
  const rule = RULE.exec(code ?? "")?.[1];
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
