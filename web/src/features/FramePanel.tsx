// The frame tab: how much of the picture the Looking Glass shows, and how deep it stands, for the quilt or the quilt
// video it shows now, the one selected in the library.
import { selectFramable } from '../model/holoPiStore';
import { useHoloPiStore } from '../model/HoloPiStoreContext';
import { FramingEditor } from './FramingEditor';

/** A Portrait's screen, until the server says which Looking Glass it has. */
const PORTRAIT_ASPECT = 1536 / 2048;

export function FramePanel() {
  const { state } = useHoloPiStore();
  const framable = selectFramable(state);
  const glass = state.status?.looking_glass;
  return (
    <section aria-label="Frame">
      {framable.medium
        ? <FramingEditor key={framable.medium.id} medium={framable.medium}
                         aspect={glass ? glass.width / glass.height : PORTRAIT_ASPECT} />
        : <p className="empty">{framable.why}</p>}
    </section>
  );
}
