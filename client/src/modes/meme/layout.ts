export type Size = { width: number; height: number };
let context: CanvasRenderingContext2D | null = null;

// Te lange woorden worden opgeknipt, zodat niets buiten de foto valt.
function wrap(words: string[], limit: number, measure: (value: string) => number) {
  const lines: string[] = [];
  let line = '';
  for (let word of words) {
    while (measure(word) > limit && word.length > 1) {
      let cut = word.length - 1;
      while (cut > 1 && measure(word.slice(0, cut)) > limit) cut--;
      if (line) { lines.push(line); line = ''; }
      lines.push(word.slice(0, cut));
      word = word.slice(cut);
    }
    const next = line ? line + ' ' + word : word;
    if (line && measure(next) > limit) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

export function layout(text: string, { width, height }: Size, place: 'top' | 'bottom') {
  const words = text.toUpperCase().split(/\s+/).filter(Boolean);
  context ||= document.createElement('canvas').getContext('2d')!;
  let font = Math.round(Math.min(width / 9, height / 6)), lines: string[] = [];
  // Krimpen tot de tekst hooguit 42% van de hoogte vult; boven en onder raken elkaar dan nooit.
  for (; ; font = Math.floor(font * 0.92)) {
    context.font = `${font}px Anton`;
    lines = wrap(words, width * 0.92, value => context!.measureText(value).width + font * 0.16);
    if (lines.length * font * 1.18 <= height * 0.42 || font <= 12) break;
  }
  const step = font * 1.18, margin = height * 0.025;
  const first = place === 'top' ? margin + font : height - margin - font * 0.12 - (lines.length - 1) * step;
  return { lines, font, step, first };
}
