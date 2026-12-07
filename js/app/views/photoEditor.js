// The photo editor of a session's photos: the photo just taken (or picked) full screen, with a crop
// box to drag (its corners, its edges, or the whole box), Rotate (a quarter turn to the right) and
// Reset; Use photo gives the photo as edited. The crop is kept in fractions of the picture
// (photoCrop.js), so the photo is edited on screen at a size the phone handles easily and cut from
// the full-size picture only once, on Use photo. Untouched, the photo is given back as it came (a
// file keeps its own bytes and camera data).
import { h } from '../../core/dom.js';
import { icons } from '../icons.js';
import * as APL from '../../ui/apl/index.js';
import {
  FULL_CROP,
  dragCrop,
  isFullCrop,
  cropPixels,
  turnsOf,
  turnedSize,
  turnCropRight,
} from '../photoCrop.js';

const VIEW_MAX = 1600; // the picture on screen: up to this on its long side
const JPEG_QUALITY = 0.92;
const STAGE_PAD = 22; // the stage's padding in base.css (.pe-stage)
const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/** The picture of `source` (a File / Blob, or a canvas) as something to draw, upright; null if it cannot be read. */
async function loadPicture(source) {
  if (source instanceof HTMLCanvasElement) return source;
  try {
    return await createImageBitmap(source, { imageOrientation: 'from-image' });
  } catch {
    // older browsers: through an <img> (it applies the camera's orientation itself)
    const url = URL.createObjectURL(source);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

const sizeOf = (pic) => ({ width: pic.naturalWidth || pic.width, height: pic.naturalHeight || pic.height });

/** `pic` turned by `turns` quarter turns clockwise and scaled by `k`, on a new canvas. */
function turnedCanvas(pic, turns, k = 1) {
  const { width: w, height: hgt } = sizeOf(pic);
  const sw = Math.max(1, Math.round(w * k));
  const sh = Math.max(1, Math.round(hgt * k));
  const out = turnedSize(sw, sh, turns);
  const c = document.createElement('canvas');
  c.width = out.width;
  c.height = out.height;
  const g = c.getContext('2d');
  const t = turnsOf(turns);
  if (t === 1) g.setTransform(0, 1, -1, 0, sh, 0);
  else if (t === 2) g.setTransform(-1, 0, 0, -1, sw, sh);
  else if (t === 3) g.setTransform(0, -1, 1, 0, 0, sw);
  g.drawImage(pic, 0, 0, sw, sh);
  return c;
}

const toBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));

/**
 * Edit `source` (a File / Blob, or a canvas taken from the camera). Resolves with the photo to keep
 * (a Blob; the `source` itself when it is a file left as it was), or null when cancelled. A picture
 * the browser cannot read (HEIC on some phones) is given back as it is, without the editor.
 */
export async function photoEditor(source, { title = 'Edit photo', doneLabel = 'Use photo' } = {}) {
  const pic = await loadPicture(source);
  if (!pic) return source instanceof Blob ? source : null;
  return new Promise((resolve) => {
    let turns = 0;
    let crop = { ...FULL_CROP };
    let view = null; // the turned picture on screen
    let closed = false;

    const canvas = h('canvas', { class: 'pe-canvas', 'aria-hidden': 'true' });
    const box = h(
      'div',
      { class: 'pe-crop', 'data-h': 'move', 'aria-hidden': 'true' },
      HANDLES.map((k) => h('span', { class: `pe-handle pe-handle--${k}`, 'data-h': k })),
    );
    const frame = h('div', { class: 'pe-frame' }, canvas, box);
    const stage = h('div', { class: 'pe-stage' }, frame);
    const status = h(
      'p',
      { class: 'live-status pe-status', role: 'status', 'aria-live': 'polite' },
      'Drag the corners to crop.',
    );
    const resetBtn = APL.Button({
      children: 'Reset',
      variant: 'secondary',
      leadingIcon: icons.undo(),
      onClick: () => reset(),
      fk: 'pe-reset',
    });
    const dialog = h(
      'dialog',
      { class: 'live-scan photo-edit', 'aria-label': title },
      h(
        'div',
        { class: 'pe-top' },
        APL.IconButton({ icon: 'close', label: 'Cancel', onClick: () => finish(null), fk: 'pe-cancel' }),
        h('h2', { class: 'pe-title' }, title),
      ),
      stage,
      status,
      h(
        'div',
        { class: 'pe-tools', role: 'group', 'aria-label': 'Edit' },
        APL.Button({
          children: 'Rotate',
          variant: 'secondary',
          leadingIcon: icons.refresh(),
          onClick: () => rotate(),
          fk: 'pe-rotate',
        }),
        resetBtn,
      ),
      h(
        'div',
        { class: 'live-actions pe-actions' },
        APL.Button({
          children: 'Cancel',
          variant: 'secondary',
          onClick: () => finish(null),
          fk: 'pe-cancel-btn',
        }),
        APL.Button({ children: doneLabel, leadingIcon: icons.check(), onClick: () => done(), fk: 'pe-done' }),
      ),
    );

    function finish(value) {
      if (closed) return;
      closed = true;
      window.removeEventListener('resize', layout);
      dialog.close();
      dialog.remove();
      resolve(value);
    }
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      finish(null);
    });
    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') e.stopPropagation();
    });

    /** Draw the picture as turned, at a screen size. */
    function draw() {
      const { width, height } = sizeOf(pic);
      view = turnedCanvas(pic, turns, Math.min(1, VIEW_MAX / Math.max(width, height)));
      canvas.width = view.width;
      canvas.height = view.height;
      canvas.getContext('2d').drawImage(view, 0, 0);
      layout();
    }

    /** Fit the frame to the stage, keeping the picture's shape; place the crop box. */
    function layout() {
      if (!view) return;
      // inside the stage's padding (STAGE_PAD on each side: room for the handles)
      const sw = stage.clientWidth - 2 * STAGE_PAD;
      const sh = stage.clientHeight - 2 * STAGE_PAD;
      if (sw <= 0 || sh <= 0) return;
      const k = Math.min(sw / view.width, sh / view.height);
      frame.style.width = `${Math.floor(view.width * k)}px`;
      frame.style.height = `${Math.floor(view.height * k)}px`;
      place();
    }
    function place() {
      box.style.left = `${crop.x * 100}%`;
      box.style.top = `${crop.y * 100}%`;
      box.style.width = `${crop.w * 100}%`;
      box.style.height = `${crop.h * 100}%`;
      resetBtn.disabled = turns === 0 && isFullCrop(crop);
    }

    function rotate() {
      turns = turnsOf(turns + 1);
      crop = turnCropRight(crop);
      draw();
    }
    function reset() {
      turns = 0;
      crop = { ...FULL_CROP };
      draw();
    }

    // dragging a handle, or the box: in fractions of the frame
    let drag = null;
    box.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const handle = e.target.closest('[data-h]')?.dataset.h || 'move';
      drag = { handle, x: e.clientX, y: e.clientY, from: crop, id: e.pointerId };
      box.setPointerCapture?.(e.pointerId);
    });
    box.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const r = frame.getBoundingClientRect();
      crop = dragCrop(
        drag.from,
        drag.handle,
        (e.clientX - drag.x) / r.width,
        (e.clientY - drag.y) / r.height,
      );
      place();
    });
    const end = () => (drag = null);
    box.addEventListener('pointerup', end);
    box.addEventListener('pointercancel', end);

    /** Use photo: the file as it came when nothing was changed, else the edit cut from the full-size picture. */
    async function done() {
      if (turns === 0 && isFullCrop(crop) && source instanceof Blob) return finish(source);
      status.textContent = 'Saving the photo…';
      const full = turns ? turnedCanvas(pic, turns) : pic;
      const { width, height } = sizeOf(full);
      const { sx, sy, sw, sh } = cropPixels(crop, width, height);
      const out = document.createElement('canvas');
      out.width = sw;
      out.height = sh;
      out.getContext('2d').drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
      const blob = await toBlob(out);
      if (!blob) {
        status.textContent = 'The photo could not be saved. Try again, or Cancel.';
        return;
      }
      finish(blob);
    }

    document.body.append(dialog);
    dialog.showModal();
    window.addEventListener('resize', layout);
    draw();
  });
}
