/**
 * O cache que sobrevive entre visitas só guarda texto. As contas do ranking são
 * feitas de Map, que o JSON comum transformaria em {} sem avisar: aqui o Map
 * vai marcado e volta igual.
 */
const MAP_TAG = "$map";

export function encodeShared(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => (item instanceof Map ? { [MAP_TAG]: [...item] } : item));
}

export function decodeShared<T>(text: string): T {
  return JSON.parse(text, (_key, item: unknown) =>
    item && typeof item === "object" && MAP_TAG in item ? new Map((item as { [MAP_TAG]: [unknown, unknown][] })[MAP_TAG]) : item) as T;
}
