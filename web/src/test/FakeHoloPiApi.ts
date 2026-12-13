// A HoloPi API in memory, for the tests: a library, a display, and failures on request.
import type { Display, Framing, Grade, GradeParameter, HoloPiApi, MediaList, Medium, Playlist, ServerStatus, UploadOptions } from '../services/HoloPiApi';
import { err, ok, type Result } from '../utils/result';

export function medium(fields: Partial<Medium> = {}): Medium {
  return {
    id: 'a1', name: 'helix_qs8x6a0.75.mp4', kind: 'quilt video', size: 1000, uploaded: '2026-11-17T11:45:02+00:00',
    width: 3360, height: 3360, columns: 8, rows: 6, reverse: false, fps: 24, frames: 480, duration: 20,
    codec: 'hevc', warning: null, grade: null, shown: false, ...fields,
  };
}

function parameter(id: string, section: string, minimum = -100, maximum = 100, decimals = 0): GradeParameter {
  const label = id[0].toUpperCase() + id.slice(1);
  return { id, label, section, description: `What the ${id} does.`, minimum, maximum, default: 0, decimals };
}

export const PARAMETERS = [
  parameter('saturation', 'Color'), parameter('exposure', 'Light', -5, 5, 2), parameter('contrast', 'Light'),
  parameter('sharpness', 'Effects', 0, 150),
];

const BLACK: Display = {
  source: null, media: null, name: null, kind: null, reverse: false, shown: false, shown_on: null, error: null,
  frame_rate: null, decoder: null, warning: null, playlist: null,
};

export class FakeHoloPiApi implements HoloPiApi {
  media: Medium[];
  display: Display = BLACK;
  failWith: string | null = null; // Every request fails with this, when set.
  uploads: { file: File; options: UploadOptions }[] = [];
  /** Uploads wait for finishUpload(), to test their progress, their order and their cancellation. */
  holdUploads = false;
  /** The names of the files that fail, the others going in. */
  failing = new Set<string>();
  /** The ids of the media whose removal fails, the others going. */
  refusing = new Set<string>();
  private pending: (() => void)[] = [];
  /** The ids showMedium() was asked for, in order. */
  shows: string[] = [];
  /** Shows wait for finishShow(), to test what is asked while the screen changes. */
  holdShows = false;
  private pendingShows: (() => void)[] = [];
  readonly docsUrl = '/api/docs';

  constructor(media: Medium[] = []) {
    this.media = media;
  }

  contentUrl(id: string) {
    return `/api/media/${id}/content`;
  }

  private answer<T>(value: T): Promise<Result<T>> {
    return Promise.resolve(this.failWith ? err(this.failWith) : ok(value));
  }

  listMedia(): Promise<Result<MediaList>> {
    return this.answer({ items: [...this.media], size: this.media.reduce((sum, m) => sum + m.size, 0), free: 9000 });
  }

  upload(file: File, options: UploadOptions, onProgress: (sent: number) => void,
         signal?: AbortSignal): Promise<Result<Medium>> {
    this.uploads.push({ file, options });
    return new Promise(resolve => {
      const done = () => {
        if (signal?.aborted) return;
        if (this.failWith) return resolve(err(this.failWith));
        if (this.failing.has(file.name)) return resolve(err(`cannot read ${file.name}`));
        onProgress(1);
        const kept = medium({ id: `id-${this.uploads.length}`, name: file.name, size: file.size, shown: options.play });
        this.media.push(kept);
        if (options.play) this.display = { ...BLACK, source: 'media', media: kept, name: kept.name, shown: true };
        resolve(ok(kept));
      };
      signal?.addEventListener('abort', () => resolve(err('stopped')), { once: true });
      onProgress(0.5);
      if (this.holdUploads) this.pending.push(done);
      else done();
    });
  }

  /** Lets the oldest upload waiting go in. */
  finishUpload() {
    this.pending.shift()?.();
  }

  /** The orders orderMedia() was asked for. */
  orders: string[][] = [];

  orderMedia(ids: string[]): Promise<Result<MediaList>> {
    this.orders.push(ids);
    if (this.failWith) return Promise.resolve(err(this.failWith));
    const known = new Set(this.media.map(m => m.id));
    if (ids.length !== known.size || !ids.every(id => known.has(id))) {
      return Promise.resolve(err("give each of the library's ids once"));
    }
    this.media = ids.map(id => this.media.find(m => m.id === id)!);
    return this.listMedia();
  }

  renameMedium(id: string, name: string): Promise<Result<Medium>> {
    if (this.failWith) return Promise.resolve(err(this.failWith));
    if (this.media.some(m => m.name === name && m.id !== id)) return Promise.resolve(err(`the library has another ${name}`));
    this.media = this.media.map(m => (m.id === id ? { ...m, name } : m));
    const renamed = this.media.find(m => m.id === id)!;
    if (this.display.media?.id === id) this.display = { ...this.display, media: renamed, name };
    return Promise.resolve(ok(renamed));
  }

  removeMedium(id: string): Promise<Result<void>> {
    if (this.refusing.has(id)) return Promise.resolve(err(`cannot remove ${id}`));
    this.media = this.media.filter(m => m.id !== id);
    if (this.display.media?.id === id) this.display = BLACK;
    return this.answer(undefined);
  }

  removeAllMedia(): Promise<Result<void>> {
    this.media = [];
    this.display = BLACK;
    return this.answer(undefined);
  }

  getDisplay(): Promise<Result<Display>> {
    return this.answer(this.display);
  }

  showMedium(id: string): Promise<Result<Display>> {
    this.shows.push(id);
    const show = () => {
      const found = this.media.find(m => m.id === id);
      if (!found) return Promise.resolve(err(`no quilt or video of the id '${id}'`));
      this.display = { ...BLACK, source: 'media', media: found, name: found.name, kind: found.kind, shown: true };
      return this.answer(this.display);
    };
    if (!this.holdShows) return show();
    return new Promise(resolve => this.pendingShows.push(() => void show().then(resolve)));
  }

  /** Lets the oldest show waiting reach the screen. */
  finishShow() {
    this.pendingShows.shift()?.();
  }

  showTestPattern(): Promise<Result<Display>> {
    this.display = { ...BLACK, source: 'test pattern', name: 'numbers', kind: 'quilt', shown: true };
    return this.answer(this.display);
  }

  playlist: Playlist = { repeat: true, transition: 'cut', transition_seconds: 1, items: [] };
  /** The playlists setPlaylist() was asked for, in order. */
  playlistsSet: Playlist[] = [];
  /** Every setPlaylist() fails with this, when set. */
  refusePlaylist: string | null = null;
  /** Playlists wait for finishPlaylist(), to test what changes meanwhile. */
  holdPlaylists = false;
  private pendingPlaylists: (() => void)[] = [];
  /** The playlist as it was, each time it was asked to play. */
  plays: Playlist[] = [];

  getPlaylist(): Promise<Result<Playlist>> {
    return this.answer(this.playlist);
  }

  setPlaylist(playlist: Playlist): Promise<Result<Playlist>> {
    this.playlistsSet.push(playlist);
    const set = () => {
      if (this.refusePlaylist) return Promise.resolve(err(this.refusePlaylist));
      if (!this.failWith) this.playlist = playlist;
      return this.answer(this.playlist);
    };
    if (!this.holdPlaylists) return set();
    return new Promise(resolve => this.pendingPlaylists.push(() => void set().then(resolve)));
  }

  /** Lets the oldest playlist waiting be kept. */
  finishPlaylist() {
    this.pendingPlaylists.shift()?.();
  }

  showPlaylist(): Promise<Result<Display>> {
    this.plays.push(this.playlist);
    const played = this.playlist.items.filter(entry => entry.enabled);
    const first = this.media.find(m => played.some(entry => entry.media_id === m.id));
    if (!first) return Promise.resolve(err('the playlist is empty'));
    this.display = { ...BLACK, source: 'media', media: first, name: first.name, kind: first.kind, shown: true,
                     playlist: { position: 1, count: played.length } };
    return this.answer(this.display);
  }

  showBlack(): Promise<Result<void>> {
    this.display = BLACK;
    return this.answer(undefined);
  }

  /** The grades kept, by their quilts' ids, and those asked for, in order. */
  grades = new Map<string, Grade>();
  gradesSet: Grade[] = [];
  /** Grades wait for finishGrade(), to test what a slider sends while the screen draws. */
  holdGrades = false;
  private pendingGrades: (() => void)[] = [];
  screen = 'gl';

  listGradeParameters(): Promise<Result<GradeParameter[]>> {
    return this.answer(PARAMETERS);
  }

  getGrade(id: string): Promise<Result<Grade>> {
    const read = () => this.answer(this.grades.get(id) ?? { enabled: true, values: {} });
    if (!this.holdReads) return read();
    return new Promise(resolve => this.pendingReads.push(() => void read().then(resolve)));
  }

  /** Reads of a grade wait for finishRead(), to test what changes meanwhile. */
  holdReads = false;
  private pendingReads: (() => void)[] = [];

  /** Lets the oldest read of a grade waiting be answered. */
  finishRead() {
    this.pendingReads.shift()?.();
  }

  setGrade(id: string, grade: Grade): Promise<Result<void>> {
    this.gradesSet.push(grade);
    const set = () => {
      this.grades.set(id, grade);
      return this.answer(undefined);
    };
    if (!this.holdGrades) return set();
    return new Promise(resolve => this.pendingGrades.push(() => void set().then(resolve)));
  }

  /** Lets the oldest grade waiting be drawn. */
  finishGrade() {
    this.pendingGrades.shift()?.();
  }

  /** The saves asked for: the quilt's id, and its grade at that moment. */
  saves: { id: string; grade: Grade | undefined }[] = [];
  /** Saves wait for finishSave(). */
  holdSaves = false;
  private pendingSaves: (() => void)[] = [];

  saveGraded(id: string): Promise<Result<Medium>> {
    this.saves.push({ id, grade: this.grades.get(id) });
    const saved = medium({ id: `saved-${this.saves.length}`, name: 'helix-graded_qs8x6a0.75.png', kind: 'quilt' });
    const save = () => {
      if (!this.failWith) this.media.push(saved);
      return this.answer(saved);
    };
    if (!this.holdSaves) return save();
    return new Promise(resolve => this.pendingSaves.push(() => void save().then(resolve)));
  }

  /** Lets the oldest save waiting end. */
  finishSave() {
    this.pendingSaves.shift()?.();
  }

  /** The framings kept, by their media's ids, and those asked for, in order. */
  framings = new Map<string, Framing>();
  framingsSet: Framing[] = [];
  /** Framings wait for finishFraming(), to test what the mouse sends while the screen draws. */
  holdFramings = false;
  private pendingFramings: (() => void)[] = [];
  /** The views given, and those given back. */
  views: string[] = [];
  released: string[] = [];
  /** Every getView() fails with this, when set. */
  refuseViews: string | null = null;
  getFraming(id: string): Promise<Result<Framing>> {
    return this.answer(this.framings.get(id) ?? { zoom: 1, pan_x: 0, pan_y: 0, depth: 0 });
  }
  setFraming(id: string, framing: Framing): Promise<Result<void>> {
    this.framingsSet.push(framing);
    const set = () => {
      if (!this.failWith) this.framings.set(id, framing);
      return this.answer(undefined);
    };
    if (!this.holdFramings) return set();
    return new Promise(resolve => this.pendingFramings.push(() => void set().then(resolve)));
  }
  /** Lets the oldest framing waiting be drawn. */
  finishFraming() {
    this.pendingFramings.shift()?.();
  }
  getView(id: string, index: number): Promise<Result<string>> {
    if (this.refuseViews) return Promise.resolve(err(this.refuseViews));
    const url = `blob:${id}/${index}`;
    this.views.push(url);
    return this.answer(url);
  }
  releaseView(url: string) {
    this.released.push(url);
  }
  getStatus(): Promise<Result<ServerStatus>> {
    return this.answer({ version: '0.1.0', screen: this.screen, looking_glass: { serial: 'LKG-PORT-00000', width: 1536, height: 2048 },
                         calibration_error: null, display: this.display });
  }
}
