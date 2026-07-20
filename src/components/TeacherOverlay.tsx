import { forwardRef } from "react";

export type TeacherState = "idle" | "thinking" | "pointing" | "speaking" | "error";

/**
 * Where the guide line starts for each live-action pose. Coordinates are
 * normalized inside the shared teacher canvas.
 */
export function getHandAnchorNorm(state: TeacherState) {
  if (state === "pointing") return { x: 0.07, y: 0.13 };
  if (state === "speaking") return { x: 0.22, y: 0.24 };
  return { x: 0.46, y: 0.18 };
}

type Props = {
  state: TeacherState;
  thinkingLabel?: string;
  onImageLoad?: () => void;
};

const poseImages = {
  idle: "/teacher/live-teacher-idle.png",
  thinking: "/teacher/japanese-teacher.png",
  pointing: "/teacher/live-teacher-pointing.png",
  speakingOpen: "/teacher/live-teacher-speaking-open.png",
  speakingClosed: "/teacher/live-teacher-speaking-closed.png",
  speakingBlink: "/teacher/live-teacher-speaking-blink.png",
} as const;

const TeacherOverlay = forwardRef<HTMLDivElement, Props>(function TeacherOverlay({ state, thinkingLabel, onImageLoad }, ref) {
  const poseState = state === "error" ? "idle" : state;
  return (
    <div
      ref={ref}
      className={`teacher-overlay teacher-state-${state}`}
      data-state={state}
      role="img"
      aria-label="教科書を解説する先生"
    >
      {state === "thinking" && thinkingLabel && (
        <div className="teacher-chip" role="status" aria-live="polite">
          <span className="teacher-chip-dots"><i /><i /><i /></span>
          {thinkingLabel}
        </div>
      )}
      {state === "error" && <div className="teacher-error-badge">!</div>}
      <div className="teacher-live-rig" aria-hidden="true">
        <img className={`teacher-pose teacher-pose-idle ${poseState === "idle" ? "active" : ""}`} src={poseImages.idle} alt="" draggable={false} onLoad={onImageLoad} />
        <img className={`teacher-pose teacher-pose-thinking ${poseState === "thinking" ? "active" : ""}`} src={poseImages.thinking} alt="" draggable={false} onLoad={onImageLoad} />
        <img className={`teacher-pose teacher-pose-pointing ${poseState === "pointing" ? "active" : ""}`} src={poseImages.pointing} alt="" draggable={false} onLoad={onImageLoad} />
        <span className={`teacher-speaking-frames ${poseState === "speaking" ? "active" : ""}`}>
          <img className="teacher-pose teacher-mouth-open" src={poseImages.speakingOpen} alt="" draggable={false} onLoad={onImageLoad} />
          <img className="teacher-pose teacher-mouth-closed" src={poseImages.speakingClosed} alt="" draggable={false} onLoad={onImageLoad} />
          <img className="teacher-pose teacher-blink" src={poseImages.speakingBlink} alt="" draggable={false} onLoad={onImageLoad} />
        </span>
      </div>
    </div>
  );
});

export default TeacherOverlay;
