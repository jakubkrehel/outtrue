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
    const name = rule.includes("/") ? rule : `outtrue/${rule}`;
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

type RuleName<Key> = Key extends `${string}/${string}`
  ? Key
  : Key extends string
    ? `outtrue/${Key}`
    : never;

type Severity<Value> = Value extends readonly unknown[]
  ? Value[0]
  : Exclude<Value, undefined | "off" | 0>;

type CountedRules<Entries, Names> = {
  [Name in keyof Entries]: [Name & Names] extends [never]
    ? Entries[Name]
    : | Entries[Name]
      | [Severity<Entries[Name]>, { baseline: Record<string, number> }];
};

type CountedConfig<Given, Names> = {
  [Key in keyof Given]: Key extends "rules"
    ? CountedRules<Given[Key], Names>
    : Key extends "extends" | "overrides"
      ? CountedConfigs<Given[Key], Names>
      : Given[Key];
};

type CountedConfigs<Configs, Names> = {
  [Index in keyof Configs]: CountedConfig<Configs[Index], Names>;
};

function countOverrides(config: Config, baseline: Baseline): Config {
  return {
    ...config,
    ...(config.extends && {
      extends: config.extends.map((shared) => countOverrides(shared, baseline)),
    }),
    ...(config.overrides && {
      overrides: config.overrides.map((override) => ({
        ...override,
        rules: counted(override.rules, override.rules ?? {}, baseline),
      })),
    }),
  };
}

export function withBaseline<Given extends Config, Counts extends Baseline>(
  config: Given,
  baseline: Counts,
) {
  return {
    ...countOverrides(config, baseline),
    rules: counted(config.rules, configuredRules(config), baseline),
  } as CountedConfig<Given, RuleName<keyof Counts>>;
}
