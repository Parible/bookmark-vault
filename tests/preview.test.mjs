import test from 'node:test';
import assert from 'node:assert/strict';
import { autoColor, cleanPreview, decodeEntry, encodeEntry, IMAGE_MAX, inkFor, isStoredImage, PALETTE, previewFor, siteName } from '../src/lib/preview.js';
const image = 'data:image/webp;base64,AAAA';
test('site names skip generic subdomains and keep addresses readable', () => {
  assert.equal(siteName('https://www.example.com/a'), 'Example'); assert.equal(siteName('https://docs.example.com'), 'Example');
  assert.equal(siteName('http://127.0.0.1:3000'), '127.0.0.1'); assert.equal(siteName('http://localhost:5173'), 'localhost');
});
test('automatic colours are stable and every palette colour has readable text', () => {
  assert.equal(autoColor('https://example.com/a'), autoColor('https://www.example.com/b')); assert.ok(PALETTE.includes(autoColor('https://example.com')));
  assert.equal(inkFor('#17181c'), '#ffffff'); assert.equal(inkFor('#f2b632'), '#16171b');
});
test('index entries round-trip and damaged ones fall back to an automatic cover', () => {
  const entry = { mode: 'shot', color: '#0a62f0', version: '123' }; assert.deepEqual(decodeEntry(encodeEntry(entry)), entry);
  for (const bad of [undefined, 5, '', 'x|#0a62f0|1', 's|red|1', 's|#0a62f0|x']) assert.equal(decodeEntry(bad), null);
  assert.equal(previewFor({ id: 'a', url: 'https://example.com' }, { a: 's|url(x)|1' }).mode, 'cover');
});
test('only bounded local image data is accepted, never a remote address', () => {
  assert.ok(isStoredImage(image));
  for (const bad of ['https://example.com/a.png', 'data:image/svg+xml;base64,AAAA', 'data:text/html;base64,AAAA', image + '"', 'data:image/webp;base64,' + 'A'.repeat(IMAGE_MAX)]) assert.equal(isStoredImage(bad), false);
  assert.throws(() => cleanPreview({ mode: 'shot', color: '#0a62f0' })); assert.throws(() => cleanPreview({ mode: 'cover', color: 'red' }));
  assert.deepEqual(cleanPreview({ mode: 'cover', color: '#0a62f0', image }), { mode: 'cover', color: '#0a62f0' });
});
