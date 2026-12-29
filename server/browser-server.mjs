import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
const dir = await mkdtemp(path.join(tmpdir(), 'pubquiz-browser-'));
const child = spawn(process.execPath, ['--experimental-sqlite', 'index.js'], { cwd: import.meta.dirname, env: { ...process.env, NODE_ENV: 'test', DATA_DIR: dir, PORT: '3009', ADMIN_KEY: '', PUBLIC_URL: 'http://127.0.0.1:5178' }, stdio: 'inherit' });
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  child.kill();
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
child.on('exit', async code => {
  await rm(dir, { recursive: true, force: true });
  process.exitCode = stopping ? 0 : code || 0;
});
