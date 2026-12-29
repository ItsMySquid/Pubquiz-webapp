// Alleen een hint voor de host: lijkt de gok op de opdracht, ondanks spelfouten of andere lidwoorden?
const plain = (value: string) => value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ')
  .split(' ').filter(word => word && !['teken', 'een', 'de', 'het', 'n', 'jullie', 'je'].includes(word)).join(' ');

function distance(a: string, b: string) {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

export function looksRight(guess: string, accepted: string[]) {
  const given = plain(guess);
  return !!given && accepted.some(option => {
    const wanted = plain(option);
    return !!wanted && distance(given, wanted) <= Math.floor(wanted.length / 5);
  });
}
