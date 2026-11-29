interface Config {
  extends?: unknown[];
  rules?: Record<string, unknown>;
}

function rulesOf(config: unknown): Record<string, unknown> {
  return typeof config === "object" && config !== null
    ? ((config as Config).rules ?? {})
    : {};
}

export function withBaseline<Given extends Config>(
  config: Given,
  baseline: Record<string, Record<string, number>>,
): Given {
  const configured: Record<string, unknown> = Object.assign(
    {},
    ...(config.extends ?? []).map(rulesOf),
    config.rules,
  );
  const rules = { ...config.rules };

  for (const [rule, counts] of Object.entries(baseline)) {
    const name = `design-system/${rule}`;
    const entry = configured[name];
    const [severity, options] = (Array.isArray(entry) ? entry : [entry]) as [
      unknown,
      object | undefined,
    ];

    if (severity !== undefined && severity !== "off" && severity !== 0) {
      rules[name] = [severity, { ...options, baseline: counts }];
    }
  }

  return { ...config, rules };
}
