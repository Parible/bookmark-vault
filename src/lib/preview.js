// Pure preview helpers. No network request is made here.
import { domain, safeHref } from './model.js';
export const PALETTE = ['#0a62f0', '#e2432f', '#0c5a49', '#f2b632', '#5b46e8', '#d9437f', '#17181c', '#0e7c86'];
const GENERIC = new Set(['www', 'app', 'blog', 'docs', 'doc', 'developer', 'developers', 'dev', 'api', 'en', 'm', 'web', 'go', 'my', 'help', 'support']);
export const MAX_AUTO_PREVIEWS = 3;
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
  return 1.05 / (0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5) + 0.05) >= 4.5 ? '#ffffff' : '#16171b';
}
// Restrict embedding to ordinary HTTPS domain names on the default port.
// The browser (not a server proxy) performs any request. DNS and redirects
// are controlled by the destination, so this is not a network security filter.
export function livePreviewUrl(raw, appOrigin = '', automatic = false) {
  const href = safeHref(raw);
  if (!href) return undefined;
  const url = new URL(href);
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.origin === appOrigin) return undefined;
  if (!host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':') ||
    /(?:^|\.)(localhost|local|internal|lan|home|corp|test|invalid|onion|arpa)$/.test(host)) return undefined;
  // Auto mode deliberately omits query strings and fragments instead of
  // silently requesting links that may contain private access tokens.
  if (automatic && (url.search || url.hash)) return undefined;
  return url.href;
}
export function chooseAutomaticPreviews(visible, suppressed = [], manualId = '') {
  const ids = [...new Set(visible)].filter(id => id !== manualId && !suppressed.includes(id));
  return ids.slice(0, MAX_AUTO_PREVIEWS - (manualId ? 1 : 0));
}
