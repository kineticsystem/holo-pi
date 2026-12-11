// The framing of one medium: its middle view, to zoom, move and bring forward with the mouse, and the same values as
// sliders. What changes shows on the Looking Glass at once. The frame tab gives it a key, so that another medium
// starts afresh.
import { ConfirmButton } from '../components/ConfirmButton';
import { ErrorMessage } from '../components/ErrorMessage';
import { FramingView } from '../components/FramingView';
import { ParameterSlider } from '../components/ParameterSlider';
import { useFraming } from '../hooks/useFraming';
import type { Medium } from '../services/HoloPiApi';
import { FRAMING_PARAMETERS, middleView } from '../utils/framingUtils';

type FramingEditorProps = { medium: Medium; /** The screen's width over its height. */ aspect: number };

export function FramingEditor({ medium, aspect }: FramingEditorProps) {
  const framing = useFraming(medium.id, middleView(medium.columns ?? 1, medium.rows ?? 1));
  return (
    <>
      <p className="totals">
        <strong>{medium.name}</strong>
        <ConfirmButton label="Reset" confirmLabel="Show the whole picture" disabled={!framing.changed}
                       onConfirm={framing.reset} />
      </p>
      <ErrorMessage text={framing.error} />
      {framing.loading && <p className="empty">Asking the server…</p>}
      <div className="frame">
        <FramingView src={framing.picture} label={`The middle view of ${medium.name}`} box={framing.box} aspect={aspect}
                     onZoom={framing.zoomAt} onPan={framing.panBy} onDepth={framing.deepenBy} onReset={framing.reset} />
        <div className="controls">
          {framing.framing && FRAMING_PARAMETERS.map(parameter => (
            <ParameterSlider key={parameter.id} parameter={parameter} value={framing.framing![parameter.id]}
                             onChange={value => framing.change(parameter.id, value)} />
          ))}
          <p className="empty">
            Turn the wheel to zoom, drag to move the picture, and turn the wheel with Shift to bring the scene towards
            you or away. The depth shows on the Looking Glass only: the middle view does not move with it.
            {medium.kind === 'quilt video' && ' The picture is the first frame of the video.'}
          </p>
        </div>
      </div>
    </>
  );
}
