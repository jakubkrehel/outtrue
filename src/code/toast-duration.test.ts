import { expect, test } from "vitest";

import { fixed, lint } from "../rules/rule.test-utils.ts";

const rule = "outtrue/toast-duration";

const file = (imports: string, body: string[]) =>
  `${imports}\n\nexport function Fixture({ message, options, theme, undo }: Record<string, any>) {\n  ${body.join("\n  ")}\n}\n`;

const kept = (subject: string, timer: string, lost: string, advice: string) =>
  `${subject} and ${timer}, so ${lost}. ${advice} so it stays until dismissed.`;

const failed = (timer: string, advice: string) =>
  `This error toast ${timer}, so the error can disappear before someone reads it. ${advice} so it stays until dismissed.`;

const reach = (noun: string) =>
  `the ${noun} can disappear before someone reaches it`;

const short = (written: string, scope: string, length: string, fix: string) =>
  `${written} closes ${scope} after ${length}, before most people finish reading. Write ${fix}.`;

const unset = (name: string) =>
  `<${name}> sets no duration, so every toast closes after sonner's default 4 seconds, before most people finish reading. Add duration={5000}.`;

test("reports a toast whose action or cancel button closes on a timer", () => {
  const result = lint(rule, {
    "src/actions.tsx": file(
      'import { toast, toast as notify } from "sonner";',
      [
        'toast("Event has been created", { description: "Sunday, December 03, 2023 at 9:00 AM", action: { label: "Undo", onClick: () => undo() } });',
        'notify.success("Saved", { action: <button type="button">View</button> });',
        'toast("Moved to trash", { action: { label: "Undo", onClick: undo }, duration: 8000 });',
        'toast.message("Archived", { action: { label: "Undo", onClick: undo }, cancel: { label: "Keep", onClick: undo }, duration: 3000 });',
        'toast("Delete this chat?", { action: { label: "Delete", onClick: undo }, closeButton: true });',
        'toast("Sending in 5 seconds", { cancel: { label: "Stop", onClick: undo } });',
        'toast("Uploaded", { action: { label: "Open", onClick: undo }, duration: 0 });',
      ],
    ),
  });

  expect(result["src/actions.tsx"]).toStrictEqual([
    kept(
      'This toast carries the "Undo" action',
      "closes on a timer",
      reach("action"),
      "Add duration: Infinity and closeButton: true",
    ),
    kept(
      "This toast carries an action",
      "closes on a timer",
      reach("action"),
      "Add duration: Infinity and closeButton: true",
    ),
    kept(
      'This toast carries the "Undo" action',
      "closes after duration: 8000",
      reach("action"),
      "Write duration: Infinity and closeButton: true",
    ),
    kept(
      'This toast carries the "Undo" action',
      "closes after duration: 3000",
      reach("action"),
      "Write duration: Infinity",
    ),
    kept(
      'This toast carries the "Delete" action',
      "closes on a timer",
      reach("action"),
      "Add duration: Infinity",
    ),
    kept(
      'This toast carries the "Stop" button',
      "closes on a timer",
      reach("button"),
      "Add duration: Infinity",
    ),
    kept(
      'This toast carries the "Open" action',
      "closes on a timer",
      reach("action"),
      "Write duration: Infinity and closeButton: true",
    ),
  ]);
});

test("reports a duration under five seconds and a Toaster that keeps the default", () => {
  const result = lint(rule, {
    "src/short.tsx": file(
      'import { toast, Toaster, Toaster as Sonner } from "sonner";',
      [
        'toast("Stops reset", { description: "Color stops have been reset to default.", duration: 2000 });',
        "toast.custom(() => <p>Upgrade required</p>, { duration: 4000 });",
        'toast.info("Copied", { duration: 0 });',
        "return (",
        "  <>",
        '    <Toaster position="bottom-right" toastOptions={{ className: "text-sm" }} />',
        "    <Sonner />",
        "    <Toaster duration={3000} />",
        "    <Toaster toastOptions={{ duration: 2500 }} />",
        "    <Toaster duration={0} />",
        "  </>",
        ");",
      ],
    ),
  });

  expect(result["src/short.tsx"]).toStrictEqual([
    short("duration: 2000", "this toast", "2 seconds", "duration: 5000"),
    short("duration: 4000", "this toast", "4 seconds", "duration: 5000"),
    "duration: 0 reads as no duration, so sonner closes this toast on its usual timer anyway. Write duration: Infinity to keep it open.",
    unset("Toaster"),
    unset("Sonner"),
    short("duration={3000}", "every toast", "3 seconds", "duration={5000}"),
    short("duration: 2500", "every toast", "2.5 seconds", "duration: 5000"),
    "duration={0} reads as no duration, so sonner closes every toast after its default 4 seconds anyway. Write duration={Infinity} to keep them open.",
  ]);
});

test("leaves toasts that stay, wait long enough or cannot be read", () => {
  const result = lint(rule, {
    "src/kept.tsx": file('import { toast, Toaster } from "sonner";', [
      'toast("Message deleted", { action: { label: "Undo", onClick: undo }, duration: Infinity });',
      'toast.success("Saved");',
      'toast.error("Could not save");',
      'toast("Saved", { duration: 5000 });',
      'toast("Saved", { duration: 10_000 });',
      'toast("Saved", { action: { label: "Undo", onClick: undo }, duration: Number.POSITIVE_INFINITY });',
      'toast("Saved", { action: { label: "Undo", onClick: undo }, duration: options.duration });',
      'toast("Saved", { ...options, action: { label: "Undo", onClick: undo } });',
      "toast(message, options);",
      'toast("Saved", { action: null, cancel: undefined, duration: 6000 });',
      'toast.custom(() => <p>Undo</p>, { action: { label: "Undo", onClick: undo } });',
      'toast.promise(fetch("/api"), { loading: "Saving", success: "Saved", duration: 1000 });',
      'toast.loading("Uploading", { duration: 1000 });',
      'toast.dismiss("upload");',
      "return (",
      "  <>",
      '    <Toaster duration={6000} position="bottom-right" />',
      "    <Toaster toastOptions={{ duration: 5000 }} />",
      "    <Toaster duration={options.duration} />",
      "    <Toaster toastOptions={options} />",
      '    <Toaster theme={theme as "light" | "dark"} className="toaster group" {...options} />',
      "  </>",
      ");",
    ]),
    "src/shadowed.tsx": file('import { toast } from "sonner";', [
      "const show = (toast: (text: string, data: object) => void) =>",
      '  toast("Deleted", { action: { label: "Undo", onClick: undo } });',
      "return show;",
    ]),
    "src/other.tsx": file(
      'import { toast, Toaster } from "@/hooks/use-toast";',
      [
        'toast({ title: "Scheduled", action: <button type="button">Undo</button> });',
        'toast("Copied", { duration: 1000 });',
        "return <Toaster />;",
      ],
    ),
  });

  expect(result).toStrictEqual({
    "src/kept.tsx": [],
    "src/other.tsx": [],
    "src/shadowed.tsx": [],
  });
});

test("leaves an action it cannot see or a timer the toast relies on", () => {
  const result = lint(rule, {
    "src/unsure.tsx": file('import { toast } from "sonner";', [
      "toast(message, { action: undo });",
      "toast(message, { cancel: options.cancel });",
      'toast("Deleted", { action: options.canUndo ? { label: "Undo", onClick: undo } : undefined });',
      'toast("Deleted", { action: "Undo" });',
      'toast("Deleted", { action: { onClick: undo } });',
      'toast("Deleted", { action: { label: "Undo", onClick: undo }, onAutoClose: options.commit });',
      'toast("Deleted", { action: { label: "Undo", onClick: undo }, dismissible: false });',
      'toast.error("Failed", { onAutoClose: options.retry });',
      'toast("Deleted", { action: undo, duration: 3000 });',
    ]),
  });

  expect(result["src/unsure.tsx"]).toStrictEqual([
    short("duration: 3000", "this toast", "3 seconds", "duration: 5000"),
  ]);
  expect(
    lint(
      rule,
      {
        "src/unsure.tsx": file('import { toast } from "sonner";', [
          'toast.error("Failed", { onAutoClose: options.retry });',
          'toast.error("Failed", { dismissible: options.dismissible });',
        ]),
      },
      { errors: true },
    )["src/unsure.tsx"],
  ).toStrictEqual([]);
});

test("reports an error toast on a timer when errors is on", () => {
  const files = {
    "src/errors.tsx": file('import { toast } from "sonner";', [
      'toast.error("Could not save. Check your connection and try again.");',
      'toast.error("Failed to delete", { description: message, duration: 6000 });',
      'toast.error("Failed to delete", { duration: Infinity, closeButton: true });',
    ]),
  };

  expect(lint(rule, files)["src/errors.tsx"]).toStrictEqual([]);
  expect(lint(rule, files, { errors: true })["src/errors.tsx"]).toStrictEqual([
    failed("closes on a timer", "Add duration: Infinity and closeButton: true"),
    failed(
      "closes after duration: 6000",
      "Write duration: Infinity and closeButton: true",
    ),
  ]);
});

test("writes the duration it asks for", () => {
  const before = file('import { toast, Toaster } from "sonner";', [
    'toast("Deleted", { action: { label: "Undo", onClick: undo } });',
    'toast("Deleted", { duration: 8000, action: { label: "Undo", onClick: undo } });',
    'toast("Archived", { action: { label: "Undo", onClick: undo }, cancel: { label: "Keep", onClick: undo }, duration: 3000 });',
    'toast("Deleted", { action: { label: "Undo", onClick: undo }, closeButton: false });',
    'toast("Copied", { duration: 2000 });',
    'return <Toaster position="bottom-right" />;',
  ]);

  expect(fixed(rule, before)).toBe(
    file('import { toast, Toaster } from "sonner";', [
      'toast("Deleted", { action: { label: "Undo", onClick: undo }, duration: Infinity, closeButton: true });',
      'toast("Deleted", { duration: Infinity, action: { label: "Undo", onClick: undo }, closeButton: true });',
      'toast("Archived", { action: { label: "Undo", onClick: undo }, cancel: { label: "Keep", onClick: undo }, duration: Infinity });',
      'toast("Deleted", { action: { label: "Undo", onClick: undo }, closeButton: false });',
      'toast("Copied", { duration: 5000 });',
      'return <Toaster duration={5000} position="bottom-right" />;',
    ]),
  );
  expect(
    fixed(
      rule,
      file('import { toast } from "sonner";', [
        'toast.error("Could not save");',
        'toast.error("Could not delete", {});',
      ]),
      { errors: true },
    ),
  ).toBe(
    file('import { toast } from "sonner";', [
      'toast.error("Could not save", { duration: Infinity, closeButton: true });',
      'toast.error("Could not delete", { duration: Infinity, closeButton: true });',
    ]),
  );
});

test("leaves a local component shadowing the imported Toaster", () => {
  const code =
    'import { Toaster } from "sonner";\nexport function Page({ Toaster }) { return <Toaster />; }\n';
  expect(lint(rule, { "src/page.tsx": code })["src/page.tsx"]).toStrictEqual(
    [],
  );
  expect(fixed(rule, code)).toBe(code);
});
