import { useAlarms } from "../context/AlarmContext";
import { formatWhen } from "../lib/time";

export default function AlarmOverlay() {
  const { ringing, dismiss, primeSound, soundReady } = useAlarms();
  if (!ringing) return null;

  return (
    <div className="alarm-layer" role="alertdialog" aria-modal="true" aria-label="Alarm">
      <div className="alarm-card">
        <p className="alarm-kicker">Alarm</p>
        <h2>{ringing.title}</h2>
        <p className="alarm-time">{formatWhen(ringing.at)}</p>
        <p className="alarm-body">{ringing.body}</p>
        {!soundReady && (
          <button type="button" className="sound-btn" onClick={primeSound}>
            Tap to play the alarm sound
          </button>
        )}
        <div className="alarm-actions">
          <button type="button" className="ghost" onClick={() => dismiss("snooze")}>
            Snooze 5 min
          </button>
          <button type="button" className="solid" onClick={() => dismiss("dismiss")}>
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
