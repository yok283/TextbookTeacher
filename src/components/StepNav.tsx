import type { Labels } from "../i18n";

type Props = {
  labels: Labels;
  count: number;
  activeIndex: number;
  isPaused: boolean;
  disabled: boolean;
  onSelect: (index: number) => void;
  onTogglePlayback: () => void;
};

export default function StepNav({ labels, count, activeIndex, isPaused, disabled, onSelect, onTogglePlayback }: Props) {
  return (
    <div className="step-nav" role="group" aria-label="Lesson steps">
      <button
        type="button"
        className="step-arrow"
        onClick={() => onSelect(activeIndex - 1)}
        disabled={disabled || activeIndex <= 0}
        aria-label={labels.prevPoint}
      >‹</button>
      <div className="step-dots">
        {Array.from({ length: Math.max(count, 3) }, (_, index) => (
          <button
            key={index}
            type="button"
            className={`step-dot ${index === activeIndex && !disabled ? "active" : ""}`}
            onClick={() => onSelect(index)}
            disabled={disabled || index >= count}
            aria-label={`${labels.pointLabel} ${index + 1}`}
          >{index === activeIndex && !disabled ? `${labels.pointLabel} ${index + 1}` : index + 1}</button>
        ))}
      </div>
      <button
        type="button"
        className="step-arrow"
        onClick={() => onSelect(activeIndex + 1)}
        disabled={disabled || activeIndex >= count - 1}
        aria-label={labels.nextPoint}
      >›</button>
      <span className="step-divider" />
      <button type="button" className="step-playback" onClick={onTogglePlayback} disabled={disabled}>
        {isPaused ? `▶ ${labels.resume}` : `⏸ ${labels.pause}`}
      </button>
    </div>
  );
}
