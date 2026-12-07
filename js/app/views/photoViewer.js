// A session's photos one at a time, full screen: the photo as big as the screen allows, Previous /
// Next (also the arrow keys and a swipe), "3 of 12", and Open in Google Photos for a photo that is
// there (one still waiting on the phone has no link yet). Esc or ✕ closes it; focus goes back to the
// thumbnail it was opened from.
import { h } from '../../core/dom.js';
import * as APL from '../../ui/apl/index.js';

const SWIPE_PX = 50; // a sideways drag this long turns to the next or previous photo

/**
 * Show `photos` ({ src, url, label }: the picture, its Google Photos page or null, what it is) from
 * the one at `index`. `returnFocus`: the element focused again on close.
 */
export function photoViewer(photos, index = 0, { returnFocus = null } = {}) {
  if (!photos.length) return;
  let at = Math.min(Math.max(0, index), photos.length - 1);

  const img = h('img', { class: 'pv-img', alt: '' });
  const count = h('span', { class: 'pv-count', 'aria-live': 'polite' });
  const prev = APL.IconButton({
    icon: 'back',
    label: 'Previous photo',
    onClick: () => go(-1),
    fk: 'pv-prev',
  });
  const next = APL.IconButton({ icon: 'chevron', label: 'Next photo', onClick: () => go(1), fk: 'pv-next' });
  const open = h(
    'a',
    {
      class: ['apl', 'apl-btn', 'apl-btn--secondary', 'pv-open'],
      target: '_blank',
      rel: 'noopener noreferrer',
      dataset: { fk: 'pv-open' },
    },
    'Open in Google Photos',
  );
  const waiting = h('p', { class: 'apl-cap13 pv-waiting' }, 'Waiting on this phone to be uploaded.');
  const stage = h('div', { class: 'pv-stage' }, img);
  const dialog = h(
    'dialog',
    { class: 'live-scan photo-view', 'aria-label': 'Photos of this session' },
    h(
      'div',
      { class: 'pv-top' },
      count,
      APL.IconButton({ icon: 'close', label: 'Close', onClick: () => close(), fk: 'pv-close' }),
    ),
    stage,
    h('div', { class: 'pv-bar' }, prev, h('div', { class: 'pv-mid' }, open, waiting), next),
  );

  function show() {
    const p = photos[at];
    img.src = p.src;
    img.alt = p.label || `Photo ${at + 1}`;
    count.textContent = `${at + 1} of ${photos.length}`;
    prev.disabled = at === 0;
    next.disabled = at === photos.length - 1;
    open.hidden = !p.url;
    if (p.url) open.href = p.url;
    waiting.hidden = !!p.url;
  }
  function go(step) {
    const to = at + step;
    if (to < 0 || to >= photos.length) return;
    at = to;
    show();
  }
  function close() {
    dialog.close();
    dialog.remove();
    returnFocus?.focus?.({ preventScroll: true });
  }

  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') e.stopPropagation();
    else if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'ArrowRight') go(1);
  });
  // a swipe sideways turns the photo
  let from = null;
  stage.addEventListener('pointerdown', (e) => {
    from = { x: e.clientX, y: e.clientY };
  });
  stage.addEventListener('pointerup', (e) => {
    if (!from) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    from = null;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
  });
  stage.addEventListener('pointercancel', () => (from = null));

  show();
  document.body.append(dialog);
  dialog.showModal();
}
