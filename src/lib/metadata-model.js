import {metadataUrl} from './preview.js';
export const CACHE_LIMIT = 120, TTL = 14 * 86400000, NEGATIVE_TTL = 86400000;
export const keyFor = (uid, url) => JSON.stringify([uid,url]);
export function metadataTarget(raw, origin = '') { return metadataUrl(raw, origin); }
const text = (v,max) => typeof v === 'string' ? v.trim().slice(0,max) : '';
const image = v => typeof v === 'string' && v.length <= 450000 && /^data:image\/(?:png|jpeg|webp|gif|x-icon|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '';
export function cleanMetadata(data) {
  return { title:text(data?.title,250), description:text(data?.description,1000), siteName:text(data?.siteName,120), icon:image(data?.icon), cover:image(data?.cover) };
}
export const hasMetadata = data => !!(data?.title || data?.description || data?.icon || data?.cover || data?.siteName);
export const fresh = entry => !!entry && Date.now() - entry.time < (hasMetadata(entry.data) ? TTL : NEGATIVE_TTL);
