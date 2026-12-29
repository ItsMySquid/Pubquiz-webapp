import { test } from 'node:test';
import assert from 'node:assert/strict';
import { displayOrigin } from './network.js';
const address = value => [{ address: value, family: 'IPv4', internal: false }];
test('QR: PUBLIC_URL wins; a real opened address is preserved; localhost skips virtual adapters', () => {
  const adapters = { 'vEthernet (WSL)': address('172.17.0.1'), Docker: address('172.16.0.1'), VirtualBox: address('192.168.56.1'), 'Wi-Fi': address('192.168.1.20') };
  assert.equal(displayOrigin('http://localhost:3000', 'https://quiz.example.test', adapters), 'https://quiz.example.test');
  assert.equal(displayOrigin('http://192.168.1.5:4000', '', adapters), 'http://192.168.1.5:4000');
  assert.equal(displayOrigin('http://localhost:3000', '', adapters), 'http://192.168.1.20:3000');
  assert.equal(displayOrigin('http://localhost:5173', '', {}), 'http://localhost:5173');
  assert.equal(displayOrigin('http://127.0.0.1:3000', '', adapters), 'http://127.0.0.1:3000');
});
