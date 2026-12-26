export interface Schema {
  additionalProperties?: false | Schema;
  anyOf?: Schema[];
  enum?: string[];
  items?: Schema;
  properties?: Record<string, Schema>;
  required?: string[];
  type?: "array" | "boolean" | "number" | "object" | "string";
}

interface Option<Value> {
  fallback: Value;
  home?: string;
  schema: Schema;
}

export type Shape = Record<string, Option<unknown>>;

export type Options<Given extends Shape> = {
  [Key in keyof Given]: Given[Key]["fallback"];
};

const LIST: Schema = { items: { type: "string" }, type: "array" };

export function option<Value>(schema: Schema) {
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

export function fits(value: unknown, schema: Schema): boolean {
  if (schema.anyOf) {
    return schema.anyOf.some((each) => fits(value, each));
  }
  switch (schema.type) {
    case "array": {
      const { items } = schema;
      return (
        Array.isArray(value) &&
        (items === undefined || value.every((item) => fits(item, items)))
      );
    }
    case "object": {
      return (
        typeof value === "object" &&
        value !== null &&
        !Array.isArray(value) &&
        Object.values(value).every((item) => typeof item === "string")
      );
    }
    default: {
      return typeof value === schema.type;
    }
  }
}

export function described(schema: Schema): string {
  if (schema.anyOf) {
    return schema.anyOf.map(described).join(" or ");
  }
  switch (schema.type) {
    case "array": {
      return schema.items?.type === "string" ? "a list of strings" : "a list";
    }
    case "number": {
      return "a number";
    }
    case "object": {
      return "an object";
    }
    default: {
      return "a string";
    }
  }
}
