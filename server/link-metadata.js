import { resolve4 } from 'node:dns/promises';
import https from 'node:https';
import { isIP } from 'node:net';

const HTML_LIMIT = 512 * 1024, IMAGE_LIMIT = 320 * 1024, ICON_LIMIT = 64 * 1024;
const clean = (value, max) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
export function publicUrl(raw, { asset = false, ownHost = '' } = {}) {
  if (typeof raw !== 'string' || raw.length > 4096) throw Error('Unsupported URL');
  const u = new URL(raw);
  const h = u.hostname.toLowerCase().replace(/\.$/, '');
  if (u.protocol !== 'https:' || u.port || u.username || u.password || !h.includes('.') || isIP(h) || h.includes(':') ||
      /(?:^|\.)(localhost|local|internal|lan|home|corp|test|invalid|onion|arpa)$/.test(h) ||
      h === ownHost.toLowerCase().split(':')[0] || (!asset && (u.search || u.hash))) throw Error('Unsupported URL');
  u.hash = ''; return u;
}
export function publicIPv4(address) {
  if (isIP(address) !== 4) return false;
  const [a,b,c] = address.split('.').map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && ((b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99) || b === 168)) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113));
}
const remaining = deadline => Math.max(0, deadline - Date.now());
async function within(promise, deadline) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Preview timed out')), remaining(deadline)); })]); }
  finally { clearTimeout(timer); }
}
export async function resolvePublic(host, resolver = resolve4, deadline = Date.now() + 3000) {
  const addresses = await within(resolver(host), deadline);
  if (!addresses.length || addresses.some(a => !publicIPv4(a))) throw Error('Non-public address');
  return addresses[0];
}
// Every hop is validated and DNS-pinned. No browser cookies, authorization,
// user-agent forwarding, proxy, private IPs, arbitrary ports or response HTML.
export async function getPublic(raw, { asset = false, ownHost = '', deadline = Date.now() + 8500, limit = HTML_LIMIT, redirects = 3, resolver = resolve4, request = https.request } = {}) {
  const u = publicUrl(raw, { asset, ownHost });
  const address = await resolvePublic(u.hostname, resolver, deadline);
  if (!remaining(deadline)) throw Error('Preview timed out');
  const response = await new Promise((resolve, reject) => {
    let timer;
    const finish = (error, result) => { clearTimeout(timer); error ? reject(error) : resolve(result); };
    const req = request(u, { method: 'GET', agent: false, family: 4, autoSelectFamily: false, lookup: (_host, options, callback) => options?.all ? callback(null, [{address, family: 4}]) : callback(null, address, 4),
      headers: { 'User-Agent': 'BookmarkVault/1.0 (link metadata)', Accept: asset ? 'image/*' : 'text/html,application/xhtml+xml', 'Accept-Encoding': 'identity' },
    }, res => {
      const type = String(res.headers['content-type'] || '').split(';')[0].toLowerCase().trim();
      const status = res.statusCode || 0;
      if ([301,302,303,307,308].includes(status)) { const location = res.headers.location; res.destroy(); finish(null, { redirect: location }); return; }
      if (status < 200 || status >= 300 || (res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity') ||
        (asset ? !(type.startsWith('image/') || ['application/octet-stream','application/ico','application/x-ico'].includes(type)) : !['text/html','application/xhtml+xml'].includes(type))) {
        res.destroy(); finish(Error('No public metadata')); return;
      }
      let received = 0, done = false; const chunks = [];
      const complete = (err) => { if (done) return; done = true; finish(err, { type, bytes: Buffer.concat(chunks) }); };
      res.on('data', chunk => {
        const length = Math.min(chunk.length, limit - received); if (length > 0) chunks.push(chunk.subarray(0, length)); received += chunk.length;
        if (received > limit) { complete(asset ? Error('Image too large') : undefined); res.destroy(); }
      });
      res.on('end', () => complete()); res.on('error', complete); res.on('aborted', () => complete(Error('Interrupted response')));
    });
    req.on('error', err => finish(err)); timer = setTimeout(() => req.destroy(Error('Preview timed out')), remaining(deadline)); req.end();
  });
  if ('redirect' in response) {
    if (!response.redirect || redirects < 1) throw Error('Too many redirects');
    return getPublic(new URL(response.redirect, u).href, { asset, ownHost, deadline, limit, redirects: redirects - 1, resolver, request });
  }
  return { ...response, url: u.href };
}
const entityNames = { amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ', ndash:'–', mdash:'—', hellip:'…', rsquo:'’', lsquo:'‘', rdquo:'”', ldquo:'“', copy:'©', reg:'®' };
export const decode = value => String(value || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name) => {
  if (name[0] !== '#') return entityNames[name.toLowerCase()] ?? whole;
  const n = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2),16) : Number(name.slice(1));
  return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '�';
});
function attrs(tag) {
  const result = Object.create(null);
  const body = tag.replace(/^<[^\s>]+/, '').replace(/\/?\s*>$/, '');
  for (const m of body.matchAll(/([^\s=<>/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+)))?/g)) {
    const key = m[1].toLowerCase(); if (!(key in result)) result[key] = decode(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return result;
}
export function parseMetadata(html, base) {
  // Only metadata elements in the head (or prefix of nonstandard documents).
  // Never render raw HTML; all text and assets are treated as untrusted.
  const source = html.slice(0, HTML_LIMIT).replace(/<!--[\s\S]*?(?:-->|$)/g, '').replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, '');
  const head = source.split(/<\/head\s*>|<body\b/i)[0];
  const meta = Object.create(null), icons = [];
  for (const match of head.matchAll(/<(?:meta|link)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
    const tag = match[0], a = attrs(tag);
    if (/^<meta/i.test(tag)) { const name = (a.property || a.name || a.itemprop || '').toLowerCase(); if (name && a.content && !meta[name]) meta[name] = a.content; }
    else if (/(?:^|\s)(icon|apple-touch-icon)(?:\s|$)/i.test(a.rel || '') && a.href) icons.push(a.href);
  }
  const url = value => { try { return value ? new URL(value, base).href : ''; } catch { return ''; } };
  return {
    title: clean(meta['og:title'] || meta['twitter:title'] || decode(head.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1]), 250),
    description: clean(meta['og:description'] || meta['twitter:description'] || meta.description, 1000),
    siteName: clean(meta['og:site_name'], 120),
    imageUrl: url(meta['og:image:secure_url'] || meta['og:image'] || meta['twitter:image'] || meta['twitter:image:src']),
    iconUrls: [...new Set([...icons.slice(0, 3).map(url), new URL('/favicon.ico', base).href].filter(Boolean))]
  };
}
export function imageData(bytes, type) {
  const b = Buffer.from(bytes); let mime = '';
  if (b.length >= 8 && b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) mime = 'image/png';
  else if (b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255) mime = 'image/jpeg';
  else if (b.length >= 12 && b.toString('ascii',0,4) === 'RIFF' && b.toString('ascii',8,12) === 'WEBP') mime = 'image/webp';
  else if (b.length >= 6 && /^GIF8[79]a$/.test(b.toString('ascii',0,6))) mime = 'image/gif';
  else if (b.length >= 6 && b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0) mime = 'image/x-icon';
  else if (type === 'image/svg+xml') {
    const s = b.toString('utf8').trim();
    // SVG is supplied only as a data image, with extra conservative checks.
    if (/^(?:<\?xml[^>]*>\s*)?<svg\b/i.test(s) && !/<(?:script|foreignObject|iframe|object|embed)\b|<!DOCTYPE|<!ENTITY|\bon\w+\s*=|(?:href|src)\s*=\s*["']\s*[^#]|url\s*\(\s*[^#]/i.test(s)) mime = 'image/svg+xml';
  }
  return mime ? `data:${mime};base64,${b.toString('base64')}` : '';
}
export async function fetchMetadata(raw, ownHost, fetcher = getPublic) {
  const url = publicUrl(raw, { ownHost }).href, deadline = Date.now() + 10500;
  let info = { title:'', description:'', siteName:'', imageUrl:'', iconUrls:[new URL('/favicon.ico', url).href] };
  try { const html = await fetcher(url, { ownHost, deadline: Math.min(deadline, Date.now() + 5500) }); info = parseMetadata(html.bytes.toString('utf8'), html.url); } catch { /* favicon-only fallback */ }
  const image = async (target, limit) => {
    if (!target) return '';
    try { const r = await fetcher(target, { asset:true, ownHost, deadline, limit, redirects:2 }); return imageData(r.bytes, r.type); } catch { return ''; }
  };
  const favicon = async () => { for (const target of info.iconUrls) { if (!remaining(deadline)) break; const icon = await image(target, ICON_LIMIT); if (icon) return icon; } return ''; };
  const [icon, cover] = await Promise.all([favicon(), image(info.imageUrl, IMAGE_LIMIT)]);
  return { title:info.title, description:info.description, siteName:info.siteName, icon, cover };
}
