export function sentence(items: string[], last = "and") {
  return items.length > 1
    ? `${items.slice(0, -1).join(", ")} ${last} ${items.at(-1)}`
    : items.join("");
}
