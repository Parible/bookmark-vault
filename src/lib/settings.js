export const GRID_OPTIONS = [
  ['compact', 'Compact'],
  ['comfortable', 'Comfortable'],
  ['large', 'Large'],
  ['list', 'List']
];
export const PREVIEW_OPTIONS = [
  ['manual', 'On demand'],
  ['automatic', 'Automatic'],
  ['off', 'Off']
];
export const DEFAULT_PREFERENCES = Object.freeze({ grid: 'comfortable' });
export const normalizeGrid = value => GRID_OPTIONS.some(([key]) => key === value) ? value : DEFAULT_PREFERENCES.grid;
export const normalizePreferences = value => ({ grid: normalizeGrid(value?.grid) });
export const normalizePreviewMode = value => PREVIEW_OPTIONS.some(([key]) => key === value) ? value : 'manual';
const key = uid => `bookmark-vault.preview-mode.${uid}`;
export function readPreviewMode(uid, storage) {
  try { return normalizePreviewMode((storage ?? globalThis.localStorage)?.getItem(key(uid))); } catch { return 'manual'; }
}
export function writePreviewMode(uid, mode, storage) {
  const normalized = normalizePreviewMode(mode);
  try { (storage ?? globalThis.localStorage)?.setItem(key(uid), normalized); } catch { /* still available for this session */ }
  return normalized;
}
