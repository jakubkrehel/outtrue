#!/usr/bin/env node
import { writeFileSync } from "node:fs";
import { relative } from "node:path";

const RULE = /(design-system|outtrue)\((.+)\)$/;

const NOTICE =
  /does not exist, so the rules that check primitives report nothing\.|is not followed to its file\.|Lower the baseline to \d+ so it only shrinks\.$/;

let input = "";
for await (const chunk of process.stdin) {
  input += chunk;
}

const [target] = process.argv.slice(2);

function unreadable(report) {
  if (Array.isArray(report)) {
    return `This is ESLint's JSON report, and outtrue-baseline reads Oxlint's, so no baseline was written. Run npx oxlint -f json . | npx outtrue-baseline ${target ?? "lint/design-system-baseline.json"}`;
  }
  const missing = /Cannot find module '([^']+\.json)'/.exec(input)?.[1];
  if (missing) {
    const file = relative(process.cwd(), missing);
    return `Oxlint could not load its config, because ${file} does not exist yet. Create it with {} and run the command again: echo '{}' > ${file}`;
  }
  return `Oxlint printed no JSON report, so no baseline was written. Run it with -f json, fix what it says and run the command again. It said:\n\n${input.trim()}`;
}

function parsed(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

const report = parsed(input);

if (!Array.isArray(report?.diagnostics)) {
  process.stderr.write(`outtrue-baseline: ${unreadable(report)}\n`);
  process.exit(1);
}

const baseline = {};

for (const { code, filename, message } of report.diagnostics) {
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

if (target) {
  writeFileSync(target, output);
} else {
  process.stdout.write(output);
}
