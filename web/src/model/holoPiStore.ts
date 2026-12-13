// The page's one store: the library's media, the playlist, what the Looking Glass shows, and the server's status, as
// the server last said. Every panel reads it, and changes it through these actions only.
import type { Display, GradeState, MediaList, Medium, Playlist, ServerStatus } from '../services/HoloPiApi';

export type HoloPiState = {
  media: Medium[] | null; // null until the first list arrives
  size: number;
  free: number;
  display: Display | null;
  status: ServerStatus | null;
  playlist: Playlist | null; // null until the play tab has read it
};

export type HoloPiAction =
  | { type: 'mediaListed'; list: MediaList }
  | { type: 'mediumUploaded'; medium: Medium }
  | { type: 'mediumRenamed'; medium: Medium }
  | { type: 'mediumGraded'; id: string; grade: GradeState | null }
  | { type: 'mediumRemoved'; id: string }
  | { type: 'mediaOrdered'; ids: string[] }
  | { type: 'allMediaRemoved' }
  | { type: 'displayRead'; display: Display }
  | { type: 'statusRead'; status: ServerStatus }
  | { type: 'playlistRead'; playlist: Playlist };

export const initialState: HoloPiState = { media: null, size: 0, free: 0, display: null, status: null, playlist: null };

export function holoPiReducer(state: HoloPiState, action: HoloPiAction): HoloPiState {
  switch (action.type) {
    case 'mediaListed':
      return { ...state, media: action.list.items, size: action.list.size, free: action.list.free };
    case 'mediumUploaded': {
      // An upload of a name the library has replaces it, with the same id.
      const others = (state.media ?? []).filter(medium => medium.id !== action.medium.id);
      const before = (state.media ?? []).find(medium => medium.id === action.medium.id);
      const size = state.size - (before?.size ?? 0) + action.medium.size;
      const media = before
        ? (state.media ?? []).map(medium => (medium.id === action.medium.id ? action.medium : medium))
        : [...others, action.medium];
      return { ...state, media, size, free: Math.max(0, state.free - (size - state.size)) };
    }
    case 'mediumRenamed':
      return { ...state, media: (state.media ?? []).map(m => (m.id === action.medium.id ? action.medium : m)) };
    case 'mediumGraded': {
      // Of a slider's many steps, only the first and the last change it: the others leave the state as it is.
      const regrade = (m: Medium) => (m.id === action.id && m.grade !== action.grade ? { ...m, grade: action.grade } : m);
      const media = state.media?.some(m => regrade(m) !== m) ? state.media.map(regrade) : state.media;
      const shown = state.display?.media;
      const display = state.display && shown && regrade(shown) !== shown
        ? { ...state.display, media: regrade(shown) } : state.display;
      return media === state.media && display === state.display ? state : { ...state, media, display };
    }
    case 'mediumRemoved': {
      const removed = (state.media ?? []).find(medium => medium.id === action.id);
      const media = (state.media ?? []).filter(medium => medium.id !== action.id);
      return { ...state, media, size: state.size - (removed?.size ?? 0), free: state.free + (removed?.size ?? 0) };
    }
    case 'mediaOrdered': {
      // The media in the order of the ids; those not among them, e.g. an upload meanwhile, after them.
      const media = state.media ?? [];
      const place = new Map(action.ids.map((id, index) => [id, index]));
      const ordered = [...media].sort((a, b) => (place.get(a.id) ?? Infinity) - (place.get(b.id) ?? Infinity));
      return { ...state, media: ordered };
    }
    case 'allMediaRemoved':
      return { ...state, media: [], size: 0, free: state.free + state.size };
    case 'displayRead':
      return { ...state, display: action.display };
    case 'statusRead':
      return { ...state, status: action.status, display: action.status.display };
    case 'playlistRead':
      return { ...state, playlist: action.playlist };
  }
}

/** Why the playlist plays without transitions, or null if it can have them, through the GPU. */
export function selectNoTransitions(state: HoloPiState): string | null {
  return state.status && state.status.screen !== 'gl' ? 'Transitions need the GPU: --screen gl' : null;
}

/** The quilt that can be graded, the one the Looking Glass shows, and why none can, if so. */
export function selectGradable(state: HoloPiState): { id: string; why: null } | { id: null; why: string } {
  if (state.status && state.status.screen !== 'gl') return { id: null, why: 'Grading needs the GPU: --screen gl' };
  const medium = state.display?.source === 'media' ? state.display.media : null;
  if (medium?.kind !== 'quilt') return { id: null, why: 'Show a quilt of the library to grade it' };
  return { id: medium.id, why: null };
}

/** The medium that can be framed, the quilt or the quilt video the Looking Glass shows, and why none can, if so. */
export function selectFramable(state: HoloPiState): { medium: Medium; why: null } | { medium: null; why: string } {
  if (state.status && state.status.screen !== 'gl') return { medium: null, why: 'Framing needs the GPU: --screen gl' };
  const medium = state.display?.source === 'media' ? state.display.media : null;
  if (!medium) return { medium: null, why: 'Show a quilt or a quilt video of the library to frame it' };
  if (medium.kind === 'hologram video') {
    return { medium: null, why: 'A hologram video is interleaved already: it has no views to frame' };
  }
  return { medium, why: null };
}

/** The quilts whose grade can be copied to the quilt `id`: the other graded ones, in the library's order. */
export function selectGradeSources(state: HoloPiState, id: string): Medium[] {
  return (state.media ?? []).filter(medium => medium.grade !== null && medium.id !== id);
}

/** Whether the Looking Glass plays the playlist. */
export function selectPlaying(state: HoloPiState): boolean {
  return Boolean(state.display?.playlist);
}

/** The id of the medium the Looking Glass shows, or null: from the display, so the list never needs a copy. */
export function selectShownId(state: HoloPiState): string | null {
  return state.display?.source === 'media' ? (state.display.media?.id ?? null) : null;
}
