import test from 'node:test';
import assert from 'node:assert/strict';
import { stripMetadata } from './strip-metadata.js';

const segment = (marker, body) => Buffer.concat([Buffer.from([0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255]), body]);
const tiff = Buffer.from([0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]);

test('JPEG: GPS, XMP, opmerkingen en aangeplakte beelden verdwijnen, de draairichting blijft', () => {
  const scan = Buffer.from([1, 2, 0xff, 0x00, 3, 0xff, 0xd0, 4]);
  const input = Buffer.concat([Buffer.from([0xff, 0xd8]), segment(0xe1, Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff, Buffer.from('GPS-GEHEIM')])),
    segment(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0XMP-GEHEIM')), segment(0xfe, Buffer.from('OPMERKING-GEHEIM')), segment(0xdb, Buffer.from([1, 2, 3])),
    segment(0xda, Buffer.from([1])), scan, Buffer.from([0xff, 0xd9]), Buffer.from('TWEEDE-BEELD-GEHEIM')]);
  const out = stripMetadata(input, 'image/jpeg');
  assert.doesNotMatch(out.toString('latin1'), /GEHEIM/);
  assert.ok(out.includes(scan) && out.includes(segment(0xdb, Buffer.from([1, 2, 3]))));
  assert.deepEqual([...out.subarray(-2)], [0xff, 0xd9]);
  assert.ok(out.includes(Buffer.from([0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6])));
});

test('PNG en WebP: metadatablokken verdwijnen', () => {
  const chunk = (type, body) => Buffer.concat([Buffer.from([0, 0, 0, body.length]), Buffer.from(type), Buffer.from(body), Buffer.alloc(4)]);
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', 'abc'), chunk('eXIf', 'GEHEIM'), chunk('tEXt', 'GEHEIM'), chunk('IDAT', 'beeld'), chunk('IEND', '')]);
  const cleaned = stripMetadata(png, 'image/png').toString('latin1');
  assert.doesNotMatch(cleaned, /GEHEIM/);
  assert.match(cleaned, /beeld/);
  const part = (type, body) => { const size = Buffer.alloc(4); size.writeUInt32LE(body.length); return Buffer.concat([Buffer.from(type), size, body, Buffer.alloc(body.length & 1)]); };
  const inner = Buffer.concat([Buffer.from('WEBP'), part('VP8X', Buffer.from([0x0c, 0, 0, 0, 0, 0, 0, 0, 0, 0])), part('VP8 ', Buffer.from('beeld')), part('EXIF', Buffer.from('GEHEIM')), part('XMP ', Buffer.from('GEHEIM'))]);
  const total = Buffer.alloc(4); total.writeUInt32LE(inner.length);
  const webp = stripMetadata(Buffer.concat([Buffer.from('RIFF'), total, inner]), 'image/webp');
  assert.doesNotMatch(webp.toString('latin1'), /GEHEIM/);
  assert.equal(webp[20], 0);
  assert.equal(webp.readUInt32LE(4), webp.length - 8);
});
