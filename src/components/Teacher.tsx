import { useEffect, useState } from "react";

type TeacherState = "idle" | "thinking" | "pointing" | "speaking" | "error";
type TeacherProps = { state: TeacherState };

const generatedPoseByState: Record<TeacherState, string> = {
  idle: "/teacher/hikari-idle.png",
  thinking: "/teacher/hikari-thinking.png",
  pointing: "/teacher/hikari-pointing.png",
  speaking: "/teacher/hikari-speaking.png",
  error: "/teacher/hikari-idle.png",
};

const speakingPoseSequence: TeacherState[] = ["speaking", "idle", "speaking", "pointing"];

/** AI-generated pose variants with a lightweight Live2D-like motion layer. */
export default function Teacher({ state }: TeacherProps) {
  const [gestureIndex, setGestureIndex] = useState(0);

  useEffect(() => {
    setGestureIndex(0);
    if (state !== "speaking") return;
    const timer = window.setInterval(() => setGestureIndex((index) => index + 1), 1700);
    return () => window.clearInterval(timer);
  }, [state]);

  const pose = state === "speaking"
    ? speakingPoseSequence[gestureIndex % speakingPoseSequence.length]
    : state;

  return (
    <div className={`teacher-figure teacher-${state} teacher-pose-${pose}`} data-state={state} data-pose={pose}>
      <div className="hand-anchor" data-teacher-hand="true" />
      <div className="teacher-rig">
        <img
          key={pose}
          className="teacher-generated-image"
          src={generatedPoseByState[pose]}
          alt="茶髪でスーツを着た女性の先生"
        />
      </div>
      {state === "thinking" && <div className="thinking-dots"><i /><i /><i /></div>}
      {state === "error" && <div className="error-badge">!</div>}
    </div>
  );
}
