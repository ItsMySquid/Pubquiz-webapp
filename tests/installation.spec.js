import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

test('installation: manifest and PNG app icons are served without caching account data', async ({ page, request }) => {
  if (process.env.CAPTURE_ICONS) {
    const svg = await readFile('client/public/icon.svg', 'utf8');
    for (const size of [192, 512]) {
      await page.setViewportSize({ width: size, height: size });
      await page.setContent(`<html><head><style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style></head><body>${svg}</body></html>`);
      await page.screenshot({ path: path.join(process.cwd(), 'client', 'public', `icon-${size}.png`) });
    }
  }
  const response = await request.get('/api/manifest.webmanifest');
  expect(response.ok()).toBeTruthy();
  const manifest = await response.json();
  expect(manifest.name).toBe((await (await request.get('/api/config')).json()).name);
  expect(manifest.display).toBe('standalone');
  for (const icon of manifest.icons) {
    const image = await request.get(icon.src);
    expect(image.ok()).toBeTruthy();
    expect((await image.body()).subarray(1, 4).toString()).toBe('PNG');
  }
  expect((await request.get('/api/account')).headers()['cache-control']).toBe('no-store');
});
