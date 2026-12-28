// Pure helpers for card previews. Nothing here contacts the bookmarked site.
import { domain } from './model.js';

export const PALETTE = ['#0a62f0', '#e2432f', '#0c5a49', '#f2b632', '#5b46e8', '#d9437f', '#17181c', '#0e7c86'];
export const MODES = ['shot', 'cover', 'icon'];
export const IMAGE_MAX = 400000; // Characters in the stored data URL. Mirrored in firestore.rules.
const CODES = { shot: 's', cover: 'c', icon: 'i' };
const HEX = /^#[0-9a-f]{6}$/;
const GENERIC = new Set(['www', 'app', 'blog', 'docs', 'doc', 'developer', 'developers', 'dev', 'api', 'en', 'm', 'web', 'go', 'my', 'help', 'support']);

export function siteName(url) {
  const host = domain(url);
  if (/^[\d.]+$/.test(host) || host.includes(':') || !host.includes('.')) return host;
  const parts = host.split('.');
  const label = parts.length > 2 && GENERIC.has(parts[0]) ? parts[1] : parts[0];
  return label.charAt(0).toUpperCase() + label.slice(1);
}
export function autoColor(url) {
  let hash = 0;
  for (const c of domain(url)) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}
export function inkFor(hex) {
  const channel = i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const light = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return 1.05 / (light + 0.05) >= 4.5 ? '#ffffff' : '#16171b';
}
// Index entries are short strings such as "s|#0a62f0|1767000000000" so one small document covers a whole library.
export const encodeEntry = ({ mode, color, version }) => `${CODES[mode]}|${color}|${version}`;
export function decodeEntry(value) {
  const [code, color, version] = typeof value === 'string' ? value.split('|') : [];
  const mode = MODES.find(m => CODES[m] === code);
  return mode && HEX.test(color) && /^\d{1,16}$/.test(version) ? { mode, color, version } : null;
}
export function previewFor(bookmark, entries) {
  return decodeEntry(entries?.[bookmark.id]) || { mode: 'cover', color: autoColor(bookmark.url), version: '' };
}
export const isStoredImage = value => typeof value === 'string' && value.length <= IMAGE_MAX && /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value);
export function cleanPreview({ mode, color, image }) {
  if (!MODES.includes(mode) || !HEX.test(color)) throw new Error('Choose a preview style.');
  if (mode === 'shot' && !isStoredImage(image)) throw new Error('Add a screenshot, or choose a colour cover.');
  return mode === 'shot' ? { mode, color, image } : { mode, color };
}
