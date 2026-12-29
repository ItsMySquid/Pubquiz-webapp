// Haalt metadata (GPS, camera, datum, opmerkingen) uit geüploade foto's. Alleen de draairichting blijft staan,
// anders komen telefoonfoto's op hun kant te liggen.
const EXIF = Buffer.from('Exif\0\0', 'latin1');

function orientation(segment) {
  if (!segment.subarray(0, 6).equals(EXIF)) return 0;
  const tiff = segment.subarray(6);
  const little = tiff.toString('latin1', 0, 2) === 'II';
  const u16 = at => little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at);
  const u32 = at => little ? tiff.readUInt32LE(at) : tiff.readUInt32BE(at);
  try {
    const ifd = u32(4);
    for (let i = 0; i < u16(ifd); i++) {
      const at = ifd + 2 + i * 12;
      if (u16(at) === 0x0112) return u16(at + 8);
    }
  } catch { /* kapotte Exif: dan geen draairichting */ }
  return 0;
}

function orientationSegment(value) {
  const tiff = Buffer.from([0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, value, 0, 0, 0, 0, 0, 0]);
  const head = Buffer.from([0xff, 0xe1, 0, 2 + EXIF.length + tiff.length]);
  return Buffer.concat([head, EXIF, tiff]);
}

function jpeg(data) {
  const out = [data.subarray(0, 2)];
  let at = 2, turn = 0;
  while (at + 1 < data.length) {
    if (data[at] !== 0xff) throw new Error('Beschadigde JPEG');
    const marker = data[at + 1];
    if (marker === 0xff) { at++; continue; }
    // Na het einde van de foto kunnen telefoons extra beelden met eigen metadata plakken; die vallen weg.
    if (marker === 0xd9) { out.push(data.subarray(at, at + 2)); break; }
    const end = at + 2 + data.readUInt16BE(at + 2);
    const segment = data.subarray(at + 4, end);
    if (marker === 0xe1) turn ||= orientation(segment);
    // APP1 (Exif, XMP), APP13 (IPTC), opmerkingen en de index van extra beelden (MPF) gaan eruit.
    const drop = marker === 0xe1 || marker === 0xed || marker === 0xfe || marker === 0xe2 && segment.toString('latin1', 0, 4) === 'MPF\0';
    if (!drop) out.push(data.subarray(at, end));
    at = end;
    if (marker !== 0xda) continue;
    let next = at;
    while (next + 1 < data.length && !(data[next] === 0xff && data[next + 1] !== 0 && !(data[next + 1] >= 0xd0 && data[next + 1] <= 0xd7))) next++;
    out.push(data.subarray(at, next));
    at = next;
  }
  if (turn > 1 && turn <= 8) out.splice(1, 0, orientationSegment(turn));
  return Buffer.concat(out);
}

function png(data) {
  const out = [data.subarray(0, 8)];
  for (let at = 8; at + 12 <= data.length;) {
    const end = at + 12 + data.readUInt32BE(at);
    const type = data.toString('latin1', at + 4, at + 8);
    if (!['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME'].includes(type)) out.push(data.subarray(at, end));
    at = end;
    if (type === 'IEND') break;
  }
  return Buffer.concat(out);
}

function webp(data) {
  const chunks = [];
  for (let at = 12; at + 8 <= data.length;) {
    const size = data.readUInt32LE(at + 4), end = at + 8 + size + (size & 1);
    const type = data.toString('latin1', at, at + 4);
    if (type !== 'EXIF' && type !== 'XMP ') {
      const chunk = Buffer.from(data.subarray(at, end));
      if (type === 'VP8X') chunk[8] &= ~0x0c;
      chunks.push(chunk);
    }
    at = end;
  }
  const body = Buffer.concat([Buffer.from('WEBP', 'latin1'), ...chunks]);
  const head = Buffer.from('RIFF\0\0\0\0', 'latin1');
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

export function stripMetadata(data, mime) {
  return ({ 'image/jpeg': jpeg, 'image/png': png, 'image/webp': webp })[mime]?.(data) ?? data;
}
