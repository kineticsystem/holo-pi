// HoloPi's HTTP API, as the page uses it: the types of its answers and the interface of its client. The page only
// knows this interface; App gives it the real client, the tests a fake. See the server's own documentation on
// /api/docs.
import type { Result } from '../utils/result';

export type MediaKind = 'quilt' | 'quilt video' | 'hologram video';

/** Of a graded quilt: its grade is on, or off, i.e. it is shown as uploaded and its values are kept. */
export type GradeState = 'on' | 'off';

/** A quilt or a video kept in the server's library. */
export type Medium = {
  id: string;
  name: string;
  kind: MediaKind;
  size: number;
  uploaded: string;
  width: number;
  height: number;
  columns: number | null;
  rows: number | null;
  reverse: boolean;
  fps: number | null;
  frames: number | null;
  duration: number | null;
  codec: string | null;
  warning: string | null;
  /** null when it is not graded. */
  grade: GradeState | null;
  shown: boolean;
};

export type MediaList = { items: Medium[]; size: number; free: number };

/** What the Looking Glass shows. */
export type Display = {
  source: 'media' | 'test pattern' | 'default' | null;
  media: Medium | null;
  name: string | null;
  kind: MediaKind | null;
  reverse: boolean;
  shown: boolean;
  shown_on: string | null;
  error: string | null;
  frame_rate: number | null;
  decoder: 'hardware' | 'software' | null;
  warning: string | null;
  /** While the playlist plays, which of its media is shown, from 1, and of how many; null otherwise. */
  playlist: { position: number | null; count: number } | null;
};

/** How a medium plays in the playlist: a quilt for some seconds, a video some times over; the other is null. Not
 * enabled, it is not played, and its settings are kept. */
export type PlaylistEntry = { media_id: string; enabled: boolean; seconds: number | null; loops: number | null };

/** How one medium goes into the next: a cut at once, the others drawn by the GPU. */
export type Transition = 'cut' | 'cross fade' | 'fade through black' | 'fade through white';

/** The media that play one after the other, in the library's order whatever theirs here; again and again, or once. */
export type Playlist = {
  repeat: boolean;
  transition: Transition;
  /** How long a transition takes. */
  transition_seconds: number;
  items: PlaylistEntry[];
};

/** How a quilt's light and colours are changed when it is shown: the values by their parameters' ids, those left out
 * at their defaults. Not enabled, the quilt is shown as uploaded, and the values are kept. */
export type Grade = { enabled: boolean; values: Record<string, number> };

/** One value of a grade: a slider of the grading page. */
export type GradeParameter = {
  id: string;
  label: string;
  section: string;
  description: string;
  minimum: number;
  maximum: number;
  default: number;
  decimals: number;
};

/** How much of a quilt's or a quilt video's picture is shown, and how deep it stands: the whole picture is zoom 1 and
 * the rest 0. The pans are in widths and heights of the picture, to the right and up; the depth is the shift of the
 * last view against the first, in widths of it, towards the viewer above 0. */
export type Framing = { zoom: number; pan_x: number; pan_y: number; depth: number };
export type ServerStatus = {
  version: string;
  screen: string;
  looking_glass: { serial: string; width: number; height: number } | null;
  calibration_error: string | null;
  display: Display;
};

export type UploadOptions = {
  /** The quilt's layout, when its name does not say, e.g. 8 and 6; both or neither. */
  columns: number | null;
  rows: number | null;
  /** Its views in the other order. */
  reverse: boolean;
  /** Show it at once, too. */
  play: boolean;
};

/** What the page asks of an upload: its layout only. It always shows the first file and keeps the views' order. */
export type UploadLayout = Pick<UploadOptions, 'columns' | 'rows'>;

export interface HoloPiApi {
  listMedia(signal?: AbortSignal): Promise<Result<MediaList>>;
  /** Uploads a file, reporting the share sent, 0 to 1; abort() through the signal stops it. */
  upload(file: File, options: UploadOptions, onProgress: (sent: number) => void,
         signal?: AbortSignal): Promise<Result<Medium>>;
  /** Puts the library in the order of `ids`, each of its ids once; answers the list as it is now. */
  orderMedia(ids: string[]): Promise<Result<MediaList>>;
  /** Gives a medium another name; answers it as it is now, its extension added if the name lacks it. */
  renameMedium(id: string, name: string): Promise<Result<Medium>>;
  removeMedium(id: string): Promise<Result<void>>;
  removeAllMedia(): Promise<Result<void>>;
  getDisplay(signal?: AbortSignal): Promise<Result<Display>>;
  showMedium(id: string): Promise<Result<Display>>;
  showTestPattern(): Promise<Result<Display>>;
  /** Plays the playlist, from its first medium. */
  showPlaylist(): Promise<Result<Display>>;
  showBlack(): Promise<Result<void>>;
  getPlaylist(signal?: AbortSignal): Promise<Result<Playlist>>;
  /** Replaces the playlist, which it answers as it is now; what is shown does not change. */
  setPlaylist(playlist: Playlist): Promise<Result<Playlist>>;
  /** The tools of a grade, section by section, in the order to show them. */
  listGradeParameters(signal?: AbortSignal): Promise<Result<GradeParameter[]>>;
  getGrade(id: string, signal?: AbortSignal): Promise<Result<Grade>>;
  /** Replaces a quilt's grade; if the Looking Glass shows the quilt, it answers once it is drawn with it. */
  setGrade(id: string, grade: Grade): Promise<Result<void>>;
  /** Keeps a quilt with its grade as a new quilt, which it answers; the quilt and what is shown stay. */
  saveGraded(id: string): Promise<Result<Medium>>;
  getFraming(id: string, signal?: AbortSignal): Promise<Result<Framing>>;
  /** Replaces a medium's framing; if the Looking Glass shows the quilt, it answers once it is drawn with it. */
  setFraming(id: string, framing: Framing): Promise<Result<void>>;
  /** One view of a quilt, with its grade, or of a quilt video's first frame: an address for an image, to give back
   * with releaseView() when it is no longer shown. */
  getView(id: string, index: number, signal?: AbortSignal): Promise<Result<string>>;
  releaseView(url: string): void;
  getStatus(signal?: AbortSignal): Promise<Result<ServerStatus>>;
  /** Where a medium's file downloads from. */
  contentUrl(id: string): string;
  /** Where the API's documentation is, Swagger UI. */
  readonly docsUrl: string;
}
