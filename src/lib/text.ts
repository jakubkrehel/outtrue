export function escaped(text: string) {
  return text.replaceAll(/[$()*+.?[\\\]^{|}]/g, "\\$&");
}

export function plain(text: string) {
  return text
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
