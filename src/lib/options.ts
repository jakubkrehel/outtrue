export interface Option<Value> {
  fallback: Value;
  home?: string;
  schema: object;
}

export type Shape = Record<string, Option<unknown>>;

export type Options<Given extends Shape> = {
  [Key in keyof Given]: Given[Key]["fallback"];
};

const LIST = { items: { type: "string" }, type: "array" };

export function option<Value>(schema: object) {
  return <Fallback extends Value | undefined = undefined>(
    fallback?: Fallback,
  ): Option<Fallback extends undefined ? Value | undefined : Value> => ({
    fallback: fallback as never,
    schema,
  });
}

export const list = option<string[]>(LIST);

export const string = option<string>({ type: "string" });

export const number = option<number>({ type: "number" });

export const boolean = option<boolean>({ type: "boolean" });

export const map = option<Record<string, string>>({
  additionalProperties: { type: "string" },
  type: "object",
});

export function folders(home: string): Option<string[]> {
  return {
    fallback: [],
    home,
    schema: { anyOf: [{ type: "string" }, LIST] },
  };
}
