type TeacherState = "idle" | "thinking" | "pointing" | "speaking" | "error";
type TeacherProps = { state: TeacherState };

const generatedPoseByState: Record<TeacherState, string> = {
  idle: "/teacher/hikari-idle.png",
  thinking: "/teacher/hikari-thinking.png",
  pointing: "/teacher/hikari-classroom.png",
  speaking: "/teacher/hikari-classroom.png",
  error: "/teacher/hikari-idle.png",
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
            alt="Hikari, the textbook tutor"
          />
        </div>
      </div>
      {state === "thinking" && <div className="thinking-dots"><i /><i /><i /></div>}
      {state === "error" && <div className="error-badge">!</div>}
    </div>
  );
}
