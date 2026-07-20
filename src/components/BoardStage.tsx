import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import PageViewer, { type PageGeometry } from "./PageViewer";
import TeacherOverlay, { getHandAnchorNorm, type TeacherState } from "./TeacherOverlay";
import GuideLine, { type Point } from "./GuideLine";
import type { Highlight } from "../types";

type Props = {
  imageUrl: string;
  highlights: Highlight[];
  activeId?: string;
  zoomLabel?: string;
  teacherState: TeacherState;
  thinkingLabel?: string;
  /** Whether the pointer line should connect the teacher to the active highlight. */
  guideActive: boolean;
  /** Chip shown on the board frame (demo / phone status). */
  boardBadge?: ReactNode;
  /** Step navigation strip rendered on the smartboard tray. */
  stepNav?: ReactNode;
};

type GuideGeometry = { from: Point; to: Point; targetKey: string };

/**
 * One shared coordinate space for the page, its annotations, the teacher, and
 * the pointer line. Every position used here is measured relative to this
 * component's root element, so no polling or document-level queries are needed.
 */
export default function BoardStage({ imageUrl, highlights, activeId, zoomLabel, teacherState, thinkingLabel, guideActive, boardBadge, stepNav }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const teacherRef = useRef<HTMLDivElement>(null);
  const [pageGeometry, setPageGeometry] = useState<PageGeometry | null>(null);
  const [measureTick, setMeasureTick] = useState(0);
  const [guide, setGuide] = useState<GuideGeometry | null>(null);

  const handleGeometry = useCallback((geometry: PageGeometry | null) => setPageGeometry(geometry), []);
  const bumpMeasure = useCallback(() => setMeasureTick((tick) => tick + 1), []);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(bumpMeasure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [bumpMeasure]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const screen = screenRef.current;
    const teacher = teacherRef.current;
    const activeBox = pageGeometry?.activeBox;
    if (!stage || !screen || !teacher || !activeBox || !guideActive) { setGuide(null); return; }
    const stageRect = stage.getBoundingClientRect();
    const screenRect = screen.getBoundingClientRect();
    const teacherRect = teacher.getBoundingClientRect();
    // display:none (small viewports) collapses the teacher; no line without a hand.
    if (teacherRect.width < 10 || stageRect.width < 10) { setGuide(null); return; }
    const handAnchor = getHandAnchorNorm(teacherState);
    const from = {
      x: teacherRect.left - stageRect.left + handAnchor.x * teacherRect.width,
      y: teacherRect.top - stageRect.top + handAnchor.y * teacherRect.height,
    };
    const to = {
      x: screenRect.left - stageRect.left + activeBox.x + activeBox.width + 6,
      y: screenRect.top - stageRect.top + activeBox.y + activeBox.height / 2,
    };
    setGuide({ from, to, targetKey: `${activeId ?? "none"}:${Math.round(activeBox.x)}x${Math.round(activeBox.y)}` });
  }, [pageGeometry, guideActive, activeId, measureTick, teacherState]);

  return (
    <section className="board-stage" ref={stageRef}>
      <div className="board-frame">
        {boardBadge && <div className="board-badge">{boardBadge}</div>}
        <div className="board-screen" ref={screenRef}>
          <PageViewer
            imageUrl={imageUrl}
            highlights={highlights}
            activeId={activeId}
            zoomLabel={zoomLabel}
            onGeometry={handleGeometry}
          />
        </div>
        {stepNav && <div className="board-tray">{stepNav}</div>}
      </div>
      {guide && <GuideLine from={guide.from} to={guide.to} targetKey={guide.targetKey} />}
      <TeacherOverlay ref={teacherRef} state={teacherState} thinkingLabel={thinkingLabel} onImageLoad={bumpMeasure} />
    </section>
  );
}
