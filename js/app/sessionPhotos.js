// A session's photos, kept as an archive: picked on the session's page, queued on the phone and
// uploaded to an album of that session in Google Photos (sync/photosUploader.js), the way Scan keeps
// its pictures. The session remembers its album as `photos: { albumId, albumUrl, count }`: synced
// with the rest of it, so another device signed in to the same Google account adds to the same
// album. The page shows them as thumbnails: the album's read back with the read-only scope for photos
// the app made itself (it sees nothing else of the library), and the ones still waiting on the phone.
import { formatDate } from '../core/dom.js';
import { sessionLabel } from './sessionTypes.js';

/** "Archery · 7 Dec 2026 · Competition · Club Indoor": the title of a session's album. */
export function sessionAlbumTitle(ss) {
  const event = ss.competition?.event?.trim();
  return ['Archery', formatDate(ss.date), sessionLabel(ss), event].filter(Boolean).join(' · ');
}

/** The session's `photos` once its album is made (`id`, `url`), or forgotten (`id` null: gone in Google Photos). */
export function withAlbum(photos, id, url) {
  return id
    ? { count: 0, ...photos, albumId: id, albumUrl: url || null }
    : { albumId: null, albumUrl: null, count: 0 };
}

/** The session's `photos` with one more uploaded. */
export const withUpload = (photos) => ({
  albumId: null,
  albumUrl: null,
  ...photos,
  count: (photos?.count || 0) + 1,
});

const ERRORS = {
  auth: 'Waiting for the Google sign-in to be renewed.',
  offline: 'Offline: they are uploaded when back online.',
  scope: 'Google Photos access was not granted.',
};

/**
 * The line under the session's photos: how many are in the album, how many wait on this phone and
 * why. `pending` photos of this session wait; `status` is the uploader's ({ busy, error }).
 */
export function photosLine({ count = 0, pending = 0, status = {}, allowed = true }) {
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  const parts = [];
  if (count) parts.push(`${n(count, 'photo', 'photos')} in Google Photos.`);
  if (pending) {
    if (status.busy) parts.push(`Uploading… ${pending} to go.`);
    else {
      parts.push(`${n(pending, 'photo waits', 'photos wait')} on this phone.`);
      if (!allowed) parts.push('Allow Google Photos to upload them.');
      else if (status.error) parts.push(ERRORS[status.error.kind] || status.error.message);
    }
  }
  if (!parts.length) parts.push('No photos yet. They go to an album of this session in your Google Photos.');
  return { text: parts.join(' '), warn: !!pending && !status.busy && (!allowed || !!status.error) };
}
