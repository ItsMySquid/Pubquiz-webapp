// Gelijke antwoorden (ongeacht hoofdletters) samenvoegen.
export function grouped(answers: { text: string; good: boolean | null }[] = []) {
  const map = new Map<string, { text: string; good: boolean | null; count: number }>();
  for (const { text, good } of answers) {
    const key = text.trim().toLowerCase() + good;
    const found = map.get(key);
    if (found) found.count++; else map.set(key, { text, good, count: 1 });
  }
  return [...map.values()];
}
