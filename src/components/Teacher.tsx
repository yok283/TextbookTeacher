type TeacherState = "idle" | "thinking" | "pointing" | "speaking" | "error";
type TeacherProps = { state: TeacherState };

// A single real-teacher portrait keeps the tutor recognisable while the
// state-specific motion communicates what she is doing.
const generatedPoseByState: Record<TeacherState, string> = {
  idle: "/teacher/japanese-teacher.png",
  thinking: "/teacher/japanese-teacher.png",
  pointing: "/teacher/japanese-teacher.png",
  speaking: "/teacher/japanese-teacher.png",
  error: "/teacher/japanese-teacher.png",
};

/** AI-generated pose variants with a lightweight Live2D-like motion layer. */
export default function Teacher({ state }: TeacherProps) {
  // Keep the open-left-hand pose while explaining. Switching to the
  // right-pointing pose made the guide line cross the teacher's body.
  const pose = state;

  return (
    <div className={`teacher-figure teacher-${state} teacher-pose-${pose}`} data-state={state} data-pose={pose}>
      <div className="hand-anchor" data-teacher-hand="true" />
      <div className="teacher-artwork">
        <div className="teacher-rig">
          <img
            key={pose}
            className="teacher-generated-image"
            src={generatedPoseByState[pose]}
            alt="黒髪の日本人の先生"
          />
        </div>
      </div>
      {state === "thinking" && <div className="thinking-dots"><i /><i /><i /></div>}
      {state === "error" && <div className="error-badge">!</div>}
    </div>
  );
}
