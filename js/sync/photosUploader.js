// Photos to Google Photos: the queued pictures (photoQueue.js) are uploaded one by one into an
// album the app creates (scan photos: "Archery scans"; a session's photos: an album of that session), through the Photos Library REST API, called straight
// from the browser with the Google sign-in's token. It needs the photoslibrary.appendonly scope,
// which only lets the app add new photos and albums: it can never see or change the rest of the
// library.
//
// A picture leaves the queue only once Google Photos has it. Without a token (signed out, expired,
// offline) the queue simply waits; drain() is called again when things change.

export const PHOTOS_SCOPE = 'https://www.googleapis.com/auth/photoslibrary.appendonly';
export const ALBUM_TITLE = 'Archery scans';
const API = 'https://photoslibrary.googleapis.com/v1';

/**
 * Why an upload stopped: 'auth' (no token, or it expired) · 'scope' (Photos not allowed) · 'offline'
 * · 'error' (with the HTTP `status`) · 'refused' (Google Photos would not take this one picture).
 */
export class PhotosError extends Error {
  constructor(kind, message = kind) {
    super(message);
    this.kind = kind;
  }
}

/**
 * @param deps.queue        the photo queue (add, list, remove, count)
 * @param deps.getToken     () → a valid access token or null
 * @param deps.getAlbumId   (item) → the id of the album this picture goes to, or null (none made yet)
 * @param deps.setAlbumId   (id, item, url) → remember it, with the album's Google Photos link (null
 *                          to forget it)
 * @param deps.albumTitle   (item) → the title of a new album for this picture; null: no album, the
 *                          picture only goes to the library (default: ALBUM_TITLE)
 * @param deps.onUploaded   (item) → called once Google Photos has the picture (optional)
 * @param deps.onChange     called when the queue or the state changes (optional)
 * @param deps.fetchImpl    fetch (tests pass a fake)
 */
export function createPhotosUploader({
  queue,
  getToken,
  getAlbumId,
  setAlbumId,
  albumTitle = () => ALBUM_TITLE,
  onUploaded = () => {},
  onChange = () => {},
  fetchImpl = (...a) => globalThis.fetch(...a),
}) {
  let state = { busy: false, error: null, uploaded: 0 };
  let running = null;
  let again = false;

  const set = (patch) => {
    state = { ...state, ...patch };
    onChange(state);
  };

  async function call(path, init) {
    const token = getToken();
    if (!token) throw new PhotosError('auth');
    let res;
    try {
      res = await fetchImpl(`${API}${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
    } catch {
      throw new PhotosError('offline');
    }
    if (res.status === 401) throw new PhotosError('auth');
    if (!res.ok) {
      let detail = '';
      try {
        detail = (await res.json())?.error?.message || '';
      } catch {
        /* no body */
      }
      // 403 is also "the Photos Library API is not enabled in the Cloud project": only a missing
      // permission asks the user to allow it again
      if (res.status === 403 && /insufficient|scope/i.test(detail)) throw new PhotosError('scope', detail);
      const err = new PhotosError('error', `Google Photos error ${res.status}${detail ? `: ${detail}` : ''}`);
      err.status = res.status;
      throw err;
    }
    return res;
  }

  /** The album of `item`: the remembered one, or a new one (null: no album for it). */
  async function album(item) {
    const known = getAlbumId(item);
    if (known) return known;
    const title = albumTitle(item);
    if (!title) return null;
    const res = await call('/albums', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ album: { title } }),
    });
    const { id, productUrl = null } = await res.json();
    setAlbumId(id, item, productUrl);
    return id;
  }

  /** Bytes first (an upload token comes back), then the media item, in the album. */
  async function uploadOne(item) {
    const up = await call('/uploads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Goog-Upload-Content-Type': item.blob.type || 'image/jpeg',
        'X-Goog-Upload-Protocol': 'raw',
      },
      body: item.blob,
    });
    const uploadToken = await up.text();
    const create = async (albumId) => {
      const res = await call('/mediaItems:batchCreate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...(albumId ? { albumId } : {}), newMediaItems: [{ simpleMediaItem: { fileName: item.name, uploadToken } }] }),
      });
      const result = (await res.json()).newMediaItemResults?.[0];
      const code = result?.status?.code ?? 0;
      if (code !== 0) throw new PhotosError('refused', `Google Photos refused the photo: ${result?.status?.message || code}`);
    };
    try {
      await create(await album(item));
    } catch (e) {
      // the album was deleted in Google Photos (or is not ours any more): make a new one
      if (e instanceof PhotosError && e.kind === 'error' && e.status === 400 && getAlbumId(item)) {
        setAlbumId(null, item, null);
        await create(await album(item));
      } else throw e;
    }
  }

  async function drainOnce() {
    for (;;) {
      const [item] = await queue.list();
      if (!item) return;
      try {
        await uploadOne(item);
        onUploaded(item);
        set({ uploaded: state.uploaded + 1 });
      } catch (e) {
        // a picture Google Photos will never take must not hold up the ones behind it
        if (!(e instanceof PhotosError && e.kind === 'refused')) throw e;
        console.error(e);
      }
      await queue.remove(item.id);
    }
  }

  return {
    get state() {
      return state;
    },

    /** Upload whatever waits. One drain at a time; a call while busy runs one more round after it. */
    drain() {
      if (running) {
        again = true;
        return running;
      }
      if (!getToken()) return Promise.resolve(false);
      running = (async () => {
        set({ busy: true });
        let ok = true;
        do {
          again = false;
          try {
            await drainOnce();
            set({ error: null });
          } catch (e) {
            ok = false;
            set({ error: e instanceof PhotosError ? e : new PhotosError('error', String(e?.message || e)) });
            break;
          }
        } while (again);
        set({ busy: false });
        running = null;
        return ok;
      })();
      return running;
    },

    /** Queue a picture (`extra`: kept with it, e.g. its sessionId) and start uploading it. */
    async add(name, blob, extra = {}) {
      await queue.add({ ...extra, name, blob });
      onChange(state);
      this.drain();
    },

    pending: () => queue.count(),
  };
}

// ---------------------------------------------------------------- reading an album back

/**
 * Lets the app see the photos it uploaded itself (and only those): the photos of a session's album
 * are shown on its page. Asked for on top of PHOTOS_SCOPE.
 */
export const PHOTOS_READ_SCOPE = 'https://www.googleapis.com/auth/photoslibrary.readonly.appcreateddata';

/** The most photos of one album listed (pages of 100). */
const LIST_MAX = 500;

/**
 * The photos of an album the app made, in the album's order: { id, baseUrl, url (the photo in Google
 * Photos), width, height }. A `baseUrl` works for about an hour; `=w…-h…` after it asks for a size.
 * Throws a PhotosError as the uploader does ('scope': the app may not read its photos).
 */
export async function listAlbumPhotos(albumId, { token, fetchImpl = (...a) => globalThis.fetch(...a) }) {
  if (!token) throw new PhotosError('auth');
  const items = [];
  let pageToken = null;
  do {
    let res;
    try {
      res = await fetchImpl(`${API}/mediaItems:search`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ albumId, pageSize: 100, ...(pageToken ? { pageToken } : {}) }),
      });
    } catch {
      throw new PhotosError('offline');
    }
    if (res.status === 401) throw new PhotosError('auth');
    if (!res.ok) {
      let detail = '';
      try {
        detail = (await res.json())?.error?.message || '';
      } catch {
        /* no body */
      }
      if (res.status === 403 && /insufficient|scope/i.test(detail)) throw new PhotosError('scope', detail);
      const err = new PhotosError('error', `Google Photos error ${res.status}${detail ? `: ${detail}` : ''}`);
      err.status = res.status;
      throw err;
    }
    const body = await res.json();
    for (const m of body.mediaItems || []) {
      if (!m.mimeType?.startsWith('image/')) continue;
      items.push({
        id: m.id,
        baseUrl: m.baseUrl,
        url: m.productUrl || null,
        width: Number(m.mediaMetadata?.width) || null,
        height: Number(m.mediaMetadata?.height) || null,
      });
    }
    pageToken = body.nextPageToken || null;
  } while (pageToken && items.length < LIST_MAX);
  return items;
}
