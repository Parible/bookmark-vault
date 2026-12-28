export const GRID_OPTIONS = [['compact','Compact'],['comfortable','Comfortable'],['large','Large'],['list','List']];
export const PREVIEW_OPTIONS = [['automatic','Automatic'],['manual','On demand'],['off','Off']];
export const THEME_OPTIONS = [['system','System'],['light','Light'],['dark','Dark']];
export const DEFAULT_TAGS = ['Work','Personal','Development','Design','Projects','Tools','Learning','Reading','Resources'];
export const DEFAULT_PREFERENCES = Object.freeze({ grid:'comfortable' });
export const normalizeGrid = value => GRID_OPTIONS.some(([key])=>key===value) ? value : DEFAULT_PREFERENCES.grid;
export const normalizePreferences = value => ({grid:normalizeGrid(value?.grid)});
export const normalizePreviewMode = value => PREVIEW_OPTIONS.some(([key])=>key===value) ? value : 'automatic';
export const normalizeTheme = value => THEME_OPTIONS.some(([key])=>key===value) ? value : 'system';
const key=uid=>`bookmark-vault.metadata-mode.${uid}`;
export function readPreviewMode(uid,storage) {
  try { const s=storage??globalThis.localStorage; const value=s?.getItem(key(uid)); return value==null && s?.getItem(`bookmark-vault.preview-mode.${uid}`)==='off'?'off':normalizePreviewMode(value); }catch{return 'manual';}
}
export function writePreviewMode(uid,mode,storage) {
  const normalized=normalizePreviewMode(mode);try{(storage??globalThis.localStorage)?.setItem(key(uid),normalized);}catch{}return normalized;
}
export function readTheme(storage) {try{return normalizeTheme((storage??globalThis.localStorage)?.getItem('bookmark-vault.theme'));}catch{return 'system';}}
export function writeTheme(theme,storage) {const value=normalizeTheme(theme);try{(storage??globalThis.localStorage)?.setItem('bookmark-vault.theme',value);}catch{}return value;}
