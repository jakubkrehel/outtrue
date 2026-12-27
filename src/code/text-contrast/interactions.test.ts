import { expect, test } from "vitest";

import {
  lint as runLint,
  messagePage as page,
} from "../../rules/rule.test-utils.ts";

const rule = "outtrue/text-contrast";
const path = "src/app/page.tsx";
const STYLES = '@import "tailwindcss";\n';
const lines = (...body: string[]) => body.join("\n      ");

test("measures each interaction against resting colors without combining separate states", () => {
  const result = runLint(rule, {
    "src/app/globals.css": STYLES,
    [path]: page(
      lines(
        '<button className="bg-white text-black hover:bg-black focus:text-white">Save</button>',
        '<button className="bg-black text-white focus-visible:bg-white">Edit</button>',
        '<button className="bg-white text-black active:bg-white active:text-gray-100">Cancel</button>',
        '<a className={cn("bg-white text-black", title && "hover:text-white")}>{title}</a>',
        '<button className="bg-black text-white hover:bg-white hover:text-black">Done</button>',
      ),
    ),
  });
  expect(result[path]).toStrictEqual([
    expect.stringContaining("text-black on hover:bg-black measures 0.00 Lc"),
    expect.stringContaining("focus:text-white on bg-white measures 0.00 Lc"),
    expect.stringContaining(
      "text-white on focus-visible:bg-white measures 0.00 Lc",
    ),
    expect.stringContaining("active:text-gray-100 on active:bg-white"),
    expect.stringContaining("hover:text-white on bg-white"),
  ]);
});

test("resolves dark interaction overrides and respects limited appearances", () => {
  const files = {
    "src/app/globals.css": STYLES,
    [path]: page(
      lines(
        '<button className="bg-white text-black dark:bg-black dark:text-white dark:hover:bg-white">Save</button>',
        '<button className="bg-black text-white hover:dark:text-black">Close</button>',
        '<button className="bg-white text-black hover:text-gray-900 dark:text-white dark:bg-black">Done</button>',
      ),
    ),
  };
  expect(runLint(rule, files)[path]).toStrictEqual([
    expect.stringContaining(
      "dark:text-white on dark:hover:bg-white measures 0.00 Lc in the dark theme",
    ),
    expect.stringContaining(
      "hover:dark:text-black on bg-black measures 0.00 Lc in the dark theme",
    ),
  ]);
  expect(runLint(rule, files, { appearances: ["light"] })[path]).toStrictEqual(
    [],
  );
});

test("leaves ambiguous, hidden, disabled and borderline interactions alone, even in strict APCA", () => {
  const result = runLint(
    rule,
    {
      "src/app/globals.css": STYLES,
      [path]: page(
        lines(
          ...[
            "hover:bg-sky-400",
            "hover:bg-white hover:hidden",
            "hover:bg-white hover:bg-linear-to-b",
            "hover:bg-white/50",
            "hover:bg-white hover:opacity-0",
            "hover:bg-white hover:text-black",
            "hover:bg-white md:hover:text-black",
            "hover:bg-white hover:bg-black",
            "group-hover:bg-white",
            "hover:bg-white!",
          ].map(
            (state) =>
              `<button className="bg-black text-white ${state}">Continue</button>`,
          ),
          '<button className="bg-black text-white hover:bg-white" disabled>Close</button>',
          '<button className="group bg-black text-white hover:bg-white"><span className="group-hover:text-black">Done</span></button>',
          '<button className="bg-black text-white hover:bg-white" {...props}>Send</button>',
        ),
      ),
    },
    { strict: true },
  );
  expect(result[path]).toStrictEqual([]);
});

test("keeps explicit WCAG thresholds for state changes and reports a failing resting pair just once", () => {
  const files = {
    "src/app/globals.css": STYLES,
    [path]: page(
      lines(
        '<button className="bg-black text-white hover:bg-red-500">Submit</button>',
        '<button className="bg-white text-white hover:bg-gray-50">Send</button>',
      ),
    ),
  };
  expect(runLint(rule, files, { level: "AA" })[path]).toStrictEqual([
    expect.stringContaining(
      "text-white on hover:bg-red-500 measures 3.82:1, under the 4.5:1",
    ),
    expect.stringContaining("text-white on bg-white measures 1.00:1"),
  ]);
  expect(
    runLint(rule, files, { level: "AAA", strict: true })[path]?.[0],
  ).toContain("under the 7:1");
});

test("a nested hover color does not hide a failure at rest", () => {
  const result = runLint(rule, {
    "src/app/globals.css": STYLES,
    [path]: page(
      lines(
        '<button className="bg-white text-white"><span className="hover:text-black">Read</span></button>',
        '<button className="bg-black text-white hover:bg-white"><span className="hover:text-black">Edit</span></button>',
      ),
    ),
  });
  expect(result[path]).toStrictEqual([
    expect.stringContaining("text-white on bg-white measures 0.00 Lc"),
  ]);
});

test.each(["APCA", "AA", "AAA"])(
  "independent hover and focus choices cannot hide a resting failure at %s",
  (level) => {
    const result = runLint(
      rule,
      {
        "src/app/globals.css": STYLES,
        [path]: page(
          lines(
            '<button className={cn("bg-white text-white", primary ? "hover:bg-black" : "hover:bg-blue-800", selected ? "focus:text-black" : "focus:text-blue-900")}>Save</button>',
            '<button className={cn("bg-white", primary ? "text-white" : "text-blue-800", selected ? "hover:text-black" : "hover:text-blue-900")}>Save</button>',
          ),
        ),
      },
      { level },
    );
    expect(result[path]).toStrictEqual([
      expect.stringContaining("text-white on bg-white"),
      expect.stringContaining("text-white on bg-white"),
    ]);
  },
);

test("only ambiguous paint in the same interaction can suppress a warning", () => {
  const result = runLint(rule, {
    "src/app/globals.css": STYLES,
    [path]: page(
      lines(
        '<button className="bg-white text-black hover:bg-black p-2!">Save</button>',
        '<button className="bg-white text-black hover:bg-black focus:text-sm">Save</button>',
        '<button className="group bg-white text-black hover:bg-black"><span className="group-hover:underline">Save</span></button>',
        '<button className="group bg-white text-black hover:bg-black"><span className="group-focus:text-blue-800">Save</span></button>',
        '<button className="bg-white text-black hover:bg-black md:hover:text-white active:text-white">Save</button>',
        '<button className="bg-white text-black focus:bg-gray-50 focus-visible:text-white">Save</button>',
        '<button className="bg-white text-black focus:bg-black focus-visible:text-white">Save</button>',
        '<button className="bg-white text-black hover:bg-black hover:text-white!">Save</button>',
      ),
    ),
  });
  expect(result[path]).toStrictEqual([
    ...Array(4).fill(expect.stringContaining("text-black on hover:bg-black")),
    expect.stringContaining("active:text-white on bg-white"),
    expect.stringContaining("focus-visible:text-white on focus:bg-gray-50"),
    expect.stringContaining("text-black on focus:bg-black"),
  ]);
});

test("scopes a hover fix to preserve a readable dark override", () => {
  const result = runLint(rule, {
    "src/app/globals.css": STYLES,
    [path]: page(
      lines(
        '<button className="bg-white text-black hover:bg-black dark:hover:text-white">Save</button>',
        '<button className="bg-white text-black dark:hover:bg-black dark:hover:text-white">Save</button>',
      ),
    ),
  });
  expect(result[path]).toStrictEqual([
    expect.stringContaining("Replace hover:bg-black with dark:hover:bg-black"),
  ]);
});

test("does not suggest a resting color that breaks hover", () => {
  const result = runLint(
    rule,
    {
      "src/app/globals.css": STYLES,
      [path]: page(
        '<button className="bg-gray-100 text-gray-200 hover:bg-gray-600">Go</button>',
      ),
    },
    { level: "AA" },
  );
  expect(result[path]).toStrictEqual([
    expect.stringContaining("Use a darker text color or a lighter background."),
  ]);
});

test("checks shared focus colors without mixing unrelated failures", () => {
  const result = runLint(rule, {
    "src/app/globals.css": STYLES,
    [path]: page(
      lines(
        '<button className="bg-white text-black hover:bg-black dark:hover:text-white active:text-white">Save</button>',
        '<button className="bg-white text-black focus:bg-black focus-visible:text-white">Edit</button>',
        '<button className="bg-white text-black focus-visible:bg-black focus-visible:text-white">Edit</button>',
      ),
    ),
  });
  expect(result[path]).toStrictEqual([
    expect.stringContaining("Replace hover:bg-black with dark:hover:bg-black"),
    expect.stringContaining(
      "Remove active:text-white to keep the resting colors.",
    ),
    expect.stringContaining(
      "Replace focus:bg-black with focus-visible:bg-black",
    ),
  ]);
});
