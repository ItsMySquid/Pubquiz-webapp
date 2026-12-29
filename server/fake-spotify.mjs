// Alleen voor spotify.test.mjs: bootst Spotify na in het serverproces en noteert wat er gevraagd is.
import fs from 'node:fs';
import path from 'node:path';

const realFetch = globalThis.fetch;
const log = path.join(process.env.DATA_DIR, 'spotify-calls.jsonl');
const failFlag = path.join(process.env.DATA_DIR, 'spotify-play-fails');
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, options = {}) => {
  const address = String(url);
  if (!/^https:\/\/(accounts|api)\.spotify\.com\//.test(address)) return realFetch(url, options);
  fs.appendFileSync(log, JSON.stringify({ address, auth: options.headers?.Authorization }) + '\n');
  if (address.includes('/api/token')) return json({ access_token: 'token-host', refresh_token: 'refresh', expires_in: 3600 });
  if (address.includes('/devices')) return json({ devices: [{ id: 'laptop', name: 'Laptop', is_active: true, supports_volume: true, volume_percent: 80 }] });
  if (address.includes('/search')) return json({ tracks: { items: [{ uri: 'spotify:track:abc123', name: 'Dreams', artists: [{ name: 'Fleetwood Mac' }], album: { name: 'Rumours', release_date: '1977-02-04', images: [{ url: 'https://i.scdn.co/image/x' }] } }] } });
  if (address.includes('/play?') && fs.existsSync(failFlag) && !fs.existsSync(path.join(process.env.DATA_DIR, 'spotify-play-ok'))) return json({ error: { message: 'Geen actief apparaat' } }, 404);
  return new Response(null, { status: 204 });
};
