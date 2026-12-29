// Alle platen op één tijdlijn: hoe meer er liggen, hoe kleiner ze worden. Maten in dia-pixels.
const EDGE = 36;
export const yearSize = (w: number) => Math.round(Math.min(44, Math.max(20, w * 0.31)));
export const showTitle = (w: number) => w >= 56;
export const showArtist = (w: number) => w >= 92;
const textHeight = (w: number) => Math.ceil(yearSize(w) * 1.05) + (showTitle(w) ? 40 : 0) + (showArtist(w) ? 20 : 0);

export function layoutBoard(count: number, width: number, height: number) {
  const n = Math.max(1, count);
  // In de ruimte tussen de platen staat het nummer van de plek; pas boven de 10 platen wordt die krapper.
  const gap = n <= 10 ? 36 : 22;
  let size = Math.max(24, Math.min(232, Math.floor((width - 2 * EDGE - (n - 1) * gap) / n)));
  while (size > 24 && size + textHeight(size) > height) size--;
  const left = (width - n * size - (n - 1) * gap) / 2;
  const top = Math.max(0, (height - size - textHeight(size)) / 2);
  const line = top + size / 2;
  const at = (i: number) => ({ x: left + i * (size + gap), y: top });
  // Plek i ligt voor plaat i; de laatste plek ligt na de laatste plaat.
  const slot = (i: number) => ({ x: i === 0 ? left - EDGE / 2 : i === count ? at(count - 1).x + size + EDGE / 2 : at(i).x - gap / 2, y: line });
  return { size, gap, at, slot, path: `M ${slot(0).x} ${line} H ${slot(count).x}` };
}
