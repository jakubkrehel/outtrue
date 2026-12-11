type Rules = Record<string, unknown>;

type Baseline = Record<string, Record<string, number>>;

interface Config {
  extends?: Config[];
  overrides?: { rules?: Rules }[];
  rules?: Rules;
}

function configuredRules(config: Config): Rules {
  return Object.assign(
    {},
    ...(config.extends ?? []).map(configuredRules),
    config.rules,
  );
}

function counted(
  rules: Rules | undefined,
  configured: Rules,
  baseline: Baseline,
) {
  const given = { ...rules };

  for (const [rule, counts] of Object.entries(baseline)) {
    const name = rule.includes("/") ? rule : `design-system/${rule}`;
    const entry = configured[name];
    const [severity, options] = (Array.isArray(entry) ? entry : [entry]) as [
      unknown,
      object | undefined,
    ];

    if (severity !== undefined && severity !== "off" && severity !== 0) {
      given[name] = [severity, { ...options, baseline: counts }];
    }
  }

  return given;
}

export function withBaseline<Given extends Config>(
  config: Given,
  baseline: Baseline,
): Given {
  return {
    ...config,
    rules: counted(config.rules, configuredRules(config), baseline),
    ...(config.overrides && {
      overrides: config.overrides.map((override) => ({
        ...override,
        rules: counted(override.rules, override.rules ?? {}, baseline),
      })),
    }),
  };
}
