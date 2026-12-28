import test from 'node:test';
import assert from 'node:assert/strict';
import { autoColor, inkFor, PALETTE, siteName, metadataUrl } from '../src/lib/preview.js';
import { GRID_OPTIONS, normalizeGrid, normalizePreferences, normalizePreviewMode, readPreviewMode, writePreviewMode, readTheme, writeTheme, DEFAULT_TAGS } from '../src/lib/settings.js';

test('site names skip generic subdomains and keep addresses readable', () => {
  assert.equal(siteName('https://www.example.com/a'), 'Example'); assert.equal(siteName('https://docs.example.com'), 'Example');
  assert.equal(siteName('http://127.0.0.1:3000'), '127.0.0.1'); assert.equal(siteName('http://localhost:5173'), 'localhost');
});
test('automatic colours are stable and every palette colour has readable text', () => {
  assert.equal(autoColor('https://example.com/a'), autoColor('https://www.example.com/b')); assert.ok(PALETTE.includes(autoColor('https://example.com')));
  assert.equal(inkFor('#17181c'), '#ffffff'); assert.equal(inkFor('#f2b632'), '#16171b');
});
test('metadata accepts ordinary HTTPS only, rejects own origin and dangerous or local addresses', () => {
  assert.equal(metadataUrl('example.com/path'), 'https://example.com/path');
  for (const bad of ['javascript:alert(1)', 'data:text/html,bad', 'file:///etc/passwd', 'http://example.com', 'https://foo:bar@example.com/', 'https://example.com:8443/', 'https://localhost/', 'https://127.0.0.1/', 'https://0x7f000001/', 'https://192.168.1.1/', 'https://[::1]/', 'https://my.home/', 'https://corp.internal/', 'https://svc.local/', 'https://example.test/']) assert.equal(metadataUrl(bad), undefined, bad);
  assert.equal(metadataUrl('https://vault.example.com/me','https://vault.example.com'), undefined);
});
test('metadata never sends query strings or hashes', () => {
  for(const url of ['https://example.com/?token=qa','https://example.com/#secret']) assert.equal(metadataUrl(url),undefined);
});
test('settings are validated and preview consent is isolated by account and local browser', () => {
  assert.deepEqual(normalizePreferences(undefined), { grid: 'comfortable' });
  for (const [key] of GRID_OPTIONS) assert.equal(normalizeGrid(key), key);
  assert.equal(normalizeGrid('5'), 'comfortable'); assert.equal(normalizePreviewMode('unknown'), 'automatic');
  const backing = new Map(), storage = { getItem: k => backing.get(k), setItem: (k,v) => backing.set(k,v) };
  assert.equal(readPreviewMode('owner',storage),'automatic');
  assert.equal(writePreviewMode('owner','automatic',storage),'automatic');
  assert.equal(readPreviewMode('owner',storage),'automatic'); assert.equal(readPreviewMode('other',storage),'automatic');
  assert.equal(writePreviewMode('owner','off',storage),'off');
  assert.equal(readPreviewMode('owner',storage),'off');
  assert.equal(readPreviewMode('owner',{getItem:()=>{throw Error('blocked')}}),'manual');
});

test('theme defaults to system, persists explicitly and validates choices; starter tags are suggestions', () => { const map=new Map(), storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}; assert.equal(readTheme(storage),'system'); assert.equal(writeTheme('dark',storage),'dark'); assert.equal(readTheme(storage),'dark'); assert.equal(writeTheme('bogus',storage),'system'); assert.ok(DEFAULT_TAGS.includes('Work')); assert.equal(new Set(DEFAULT_TAGS).size,DEFAULT_TAGS.length); });
