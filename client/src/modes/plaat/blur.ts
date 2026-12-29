// De vage versie wordt een eigen bestand: eerst heel klein verkleinen (detail is dan echt weg), daarna zacht vergroten.
// Zo kan niemand op de telefoon het origineel terughalen.
export async function blurred(url: string, level: number): Promise<HTMLCanvasElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const ratio = image.naturalHeight / image.naturalWidth;
  const tiny = document.createElement('canvas');
  tiny.width = Math.round(120 / (1 + (level - 1) * 0.6));
  tiny.height = Math.max(1, Math.round(tiny.width * ratio));
  const small = tiny.getContext('2d')!;
  small.imageSmoothingQuality = 'high';
  small.drawImage(image, 0, 0, tiny.width, tiny.height);
  const out = document.createElement('canvas');
  out.width = 720;
  out.height = Math.max(1, Math.round(720 * ratio));
  const soft = out.getContext('2d')!;
  const spread = 720 / tiny.width / 2;
  soft.filter = `blur(${spread}px)`;
  soft.drawImage(tiny, -spread * 2, -spread * 2, out.width + spread * 4, out.height + spread * 4);
  return out;
}
