export const euro = (n: any) => '€ ' + Number(n || 0).toLocaleString('nl-NL');
export const photos = (p: any): string[] => p?.images?.length ? p.images : p?.image ? [p.image] : [];
export const labels = (p: any) => [
  p?.location && { name: 'Plaats', value: p.location },
  p?.area && { name: 'Wonen', value: p.area + ' m²' },
  p?.plot && { name: 'Perceel', value: p.plot + ' m²' },
  p?.bedrooms && { name: 'Slaapkamers', value: p.bedrooms },
  p?.rooms && { name: 'Kamers', value: p.rooms },
  p?.energy && { name: 'Energielabel', value: p.energy },
  p?.buildYear && { name: 'Bouwjaar', value: p.buildYear },
].filter(Boolean) as { name: string; value: any }[];
export const priceChoices = (p: any): number[] | null => !p?.free && p?.options?.length === 4 && p.options.every((x: any) => +x > 0) ? p.options.map(Number) : null;
