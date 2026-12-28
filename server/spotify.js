import fs from 'fs';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clients = new Map();
export function forUser(userId) {
  const id = userId === null ? 'local' : String(userId);
  if (id !== 'local' && !/^[1-9]\d*$/.test(id)) throw new Error('Onbekende maker');
  if (!clients.has(id)) clients.set(id, createClient(id));
  return clients.get(id);
}
function createClient(id) {
const FILE = path.join(process.env.DATA_DIR || __dirname, `spotify-${id}.json`);

let store = {};
try { store = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { store = {}; }
const save = () => fs.writeFileSync(FILE, JSON.stringify(store, null, 2));

const pending = new Map();

function configured() { return !!store.client_id; }
function connected() { return !!store.refresh_token; }

function status() {
  return { configured: configured(), connected: connected(), device_id: store.device_id || null, device_name: store.device_name || null };
}

function setClientId(id) { store.client_id = id; delete store.refresh_token; save(); }

const b64url = b => b.toString('base64url');
function authUrl(redirectUri, userId, quizId) {
  for (const [key, value] of pending) if (value.expires < Date.now()) pending.delete(key);
  const verifier = crypto.randomBytes(48).toString('base64url');
  const state = crypto.randomBytes(32).toString('base64url');
  pending.set(state, { verifier, userId, quizId, expires: Date.now() + 10 * 60 * 1000 });
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const p = new URLSearchParams({
    client_id: store.client_id, response_type: 'code', redirect_uri: redirectUri, state,
    code_challenge_method: 'S256', code_challenge: challenge,
    scope: 'user-read-playback-state user-modify-playback-state streaming user-read-email',
  });
  return 'https://accounts.spotify.com/authorize?' + p;
}

async function tokenReq(body) {
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error_description || d.error || 'token fout');
  store.access_token = d.access_token;
  if (d.refresh_token) store.refresh_token = d.refresh_token;
  store.expires_at = Date.now() + (d.expires_in - 60) * 1000;
  save();
}

async function handleCallback(code, redirectUri, state, userId) {
  const session = pending.get(state);
  if (!session || session.userId !== userId || session.expires < Date.now()) throw new Error('Geen geldige auth-sessie');
  pending.delete(state);
  await tokenReq({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: store.client_id, code_verifier: session.verifier });
  return session.quizId;
}

async function token() {
  if (!connected()) throw new Error('Spotify niet verbonden');
  if (Date.now() > store.expires_at) {
    await tokenReq({ grant_type: 'refresh_token', refresh_token: store.refresh_token, client_id: store.client_id });
  }
  return store.access_token;
}

async function api(method, path, body) {
  const r = await fetch('https://api.spotify.com/v1' + path, {
    method, headers: { Authorization: 'Bearer ' + await token(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 204) return null;
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error?.message || 'Spotify API fout ' + r.status);
  return d;
}

async function devices() {
  if (!connected()) return [];
  const d = await api('GET', '/me/player/devices');
  return d.devices || [];
}

function setDevice(id, name) { store.device_id = id; store.device_name = name; save(); }

const trackUri = async (answer) => {
  if (answer.spotifyUrl) {
    const m = String(answer.spotifyUrl).match(/track[/:]([a-zA-Z0-9]+)/);
    if (m) return 'spotify:track:' + m[1];
  }
  const q = encodeURIComponent(`track:${answer.title} artist:${answer.artist}`);
  const d = await api('GET', '/search?type=track&limit=1&q=' + q);
  return d.tracks?.items?.[0]?.uri || null;
};

async function ensureDevice() {
  if (store.device_id) return store.device_id;
  const ds = await devices();
  const active = ds.find(d => d.is_active) || ds[0];
  if (!active) throw new Error('Geen Spotify-apparaat actief — open Spotify op je telefoon/laptop');
  store.device_id = active.id; store.device_name = active.name; save();
  return store.device_id;
}

async function playQuestion(answer) {
  if (!connected()) return;
  try {
    const uri = await trackUri(answer);
    if (!uri) { console.log('Spotify: geen track gevonden voor', answer.title); return; }
    const dev = await ensureDevice();
    await api('PUT', '/me/player/play?device_id=' + dev, { uris: [uri], position_ms: 0 });
    console.log('Spotify ▶', answer.artist, '-', answer.title, 'op', store.device_name);
  } catch (e) { console.log('Spotify play mislukt:', e.message); }
}

async function pause() {
  if (!connected() || !store.device_id) return;
  try { await api('PUT', '/me/player/pause?device_id=' + store.device_id); } catch { /* stil falen */ }
}

function disconnect() { delete store.refresh_token; delete store.access_token; save(); }
return { configured, connected, status, setClientId, authUrl, handleCallback, devices, setDevice, playQuestion, pause, disconnect };
}
