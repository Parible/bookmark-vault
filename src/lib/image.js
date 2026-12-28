// Shrinks a screenshot on the device before it is stored in the private library.
import { IMAGE_MAX, isStoredImage } from './preview.js';
const WIDTH = 880, RATIO = 1.07, FILE_MAX = 25 * 1024 * 1024;

function load(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That image could not be opened. Try a PNG or JPEG.')); };
    img.src = url;
  });
}
function draw(img, width, height, sourceHeight) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: width < 100 });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, img.naturalWidth, sourceHeight, 0, 0, width, height);
  return { canvas, ctx };
}
// The most common strong colour, so the site tile matches its screenshot.
function mainColor(img, sourceHeight) {
  const { ctx } = draw(img, 32, 32, sourceHeight);
  const { data } = ctx.getImageData(0, 0, 32, 32), buckets = new Map();
  for (let i = 0; i < data.length; i += 4) {
    const rgb = [data[i], data[i + 1], data[i + 2]], spread = Math.max(...rgb) - Math.min(...rgb);
    const key = rgb.map(v => v >> 5).join(), b = buckets.get(key) || { score: 0, n: 0, sum: [0, 0, 0] };
    b.score += 0.15 + spread / 255; b.n++; rgb.forEach((v, k) => { b.sum[k] += v; }); buckets.set(key, b);
  }
  const top = [...buckets.values()].sort((a, b) => b.score - a.score)[0];
  const mean = top.sum.map(v => Math.round(v / top.n));
  if (Math.min(...mean) > 225) return '#17181c'; // A near-white tile would vanish on a white card.
  return '#' + mean.map(v => v.toString(16).padStart(2, '0')).join('');
}
export async function shrinkScreenshot(file) {
  if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Choose a PNG, JPEG or WebP image.');
  if (file.size > FILE_MAX) throw new Error('That image is over 25 MB. Choose a smaller one.');
  const img = await load(file);
  if (!img.naturalWidth || !img.naturalHeight) throw new Error('That image could not be opened. Try a PNG or JPEG.');
  const sourceHeight = Math.min(img.naturalHeight, img.naturalWidth * RATIO), color = mainColor(img, sourceHeight);
  for (const [scale, quality] of [[1, 0.82], [1, 0.65], [0.75, 0.65], [0.6, 0.5]]) {
    const width = Math.max(1, Math.round(Math.min(WIDTH, img.naturalWidth) * scale));
    const { canvas } = draw(img, width, Math.max(1, Math.round(width * sourceHeight / img.naturalWidth)), sourceHeight);
    let image = canvas.toDataURL('image/webp', quality);
    if (!image.startsWith('data:image/webp')) image = canvas.toDataURL('image/jpeg', quality); // Safari cannot write WebP.
    if (image.length <= IMAGE_MAX && isStoredImage(image)) return { image, color, kilobytes: Math.max(1, Math.round(image.length * 0.75 / 1024)) };
  }
  throw new Error('That screenshot is too detailed to store. Crop it and try again.');
}
