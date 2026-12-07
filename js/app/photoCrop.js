// The crop of the photo editor (views/photoEditor.js), pure. A crop is a rectangle in fractions of
// the picture as it is shown (after any rotation): { x, y, w, h }, each 0–1, so it does not depend on
// the picture's size on screen. A drag moves one edge, one corner or (`move`) the whole box.

/** The smallest crop, as a fraction of the picture's side. */
export const CROP_MIN = 0.08;

/** The whole picture. */
export const FULL_CROP = Object.freeze({ x: 0, y: 0, w: 1, h: 1 });

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * The crop after dragging `handle` by (dx, dy), in fractions of the picture: 'move', an edge ('n',
 * 's', 'e', 'w') or a corner ('ne', 'nw', 'se', 'sw'). The box stays inside the picture and at least
 * CROP_MIN on each side; an edge stops there rather than crossing the opposite one.
 */
export function dragCrop(crop, handle, dx, dy, min = CROP_MIN) {
  let { x, y, w, h } = crop;
  if (handle === 'move') {
    return { x: clamp(x + dx, 0, 1 - w), y: clamp(y + dy, 0, 1 - h), w, h };
  }
  let left = x;
  let top = y;
  let right = x + w;
  let bottom = y + h;
  if (handle.includes('w')) left = clamp(left + dx, 0, right - min);
  if (handle.includes('e')) right = clamp(right + dx, left + min, 1);
  if (handle.includes('n')) top = clamp(top + dy, 0, bottom - min);
  if (handle.includes('s')) bottom = clamp(bottom + dy, top + min, 1);
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** Whether the crop is the whole picture (nothing cut off). */
export const isFullCrop = (crop) =>
  crop.x <= 1e-6 && crop.y <= 1e-6 && crop.w >= 1 - 1e-6 && crop.h >= 1 - 1e-6;

/** The crop in whole pixels of a picture `width` × `height` (at least 1 × 1, inside it). */
export function cropPixels(crop, width, height) {
  const sx = clamp(Math.round(crop.x * width), 0, width - 1);
  const sy = clamp(Math.round(crop.y * height), 0, height - 1);
  const sw = clamp(Math.round(crop.w * width), 1, width - sx);
  const sh = clamp(Math.round(crop.h * height), 1, height - sy);
  return { sx, sy, sw, sh };
}

/** Quarter turns clockwise, 0–3 (a turn to the left is −1). */
export const turnsOf = (n) => ((n % 4) + 4) % 4;

/** The size of a `width` × `height` picture turned by `turns` quarter turns. */
export const turnedSize = (width, height, turns) =>
  turnsOf(turns) % 2 ? { width: height, height: width } : { width, height };

/**
 * The crop of a picture turned a quarter clockwise more: the same part of the picture, in the turned
 * picture's fractions (so a crop made before turning is kept).
 */
export const turnCropRight = (c) => ({ x: 1 - c.y - c.h, y: c.x, w: c.h, h: c.w });

/** A file name for a photo of a session taken at `date`: "session-20261207-181503.jpg". */
export function photoFileName(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `session-${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}.jpg`;
}
