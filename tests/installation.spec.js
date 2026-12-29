import { test, expect } from '@playwright/test';

test('installation: manifest and PNG app icons are served without caching account data', async ({ request }) => {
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
