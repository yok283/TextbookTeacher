import { useEffect, useState } from "react";
import type { Highlight } from "../types";
import type { Labels } from "../i18n";

type Props = {
  labels: Labels;
  active: Highlight | undefined;
  activeIndex: number;
  isDemo: boolean;
  hasQuiz: boolean;
  showCheckAnswer: boolean;
  onRevealAnswer: () => void;
  onStartQuiz: () => void;
};

type BandTab = "important" | "exam" | "related" | "check";

/**
 * Compact explanation band below the stage: point takeaway on the left,
 * one insight at a time via tabs in the middle, quiz CTA on the right.
 */
export default function Chalkboard({ labels, active, activeIndex, isDemo, hasQuiz, showCheckAnswer, onRevealAnswer, onStartQuiz }: Props) {
  const [tab, setTab] = useState<BandTab>("important");
  useEffect(() => setTab("important"), [active?.id]);

  if (!active) {
    return (
      <section className="chalkboard chalkboard-band" aria-label="Tutor explanation">
        <div className="chalkboard-ready">
          <span className="chalk-label">{labels.ready}</span>
          <h2>{labels.readyTitle}</h2>
          <p>{labels.readyBody}</p>
        </div>
      </section>
    );
  }

  const tabs: { id: BandTab; label: string }[] = [
    { id: "important", label: labels.colImportant },
    { id: "exam", label: labels.colExam },
    { id: "related", label: labels.colRelated },
    { id: "check", label: labels.shortCheck },
  ];

  return (
    <section className="chalkboard chalkboard-band" aria-label="Tutor explanation">
      <div className="band-grid" key={active.id}>
        <div className="band-summary" aria-live="polite">
          <span className="chalk-point-chip">{labels.pointLabel} {activeIndex + 1}</span>
          <h2>{active.speech.replace(/^This is important[.:]\s*/i, "")}</h2>
          <small className="source-chip">SOURCE: {active.text}</small>
        </div>
        <div className="band-insight">
          <div className="band-tabs" role="tablist" aria-label="Explanation type">
            {tabs.map(({ id, label }) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>
          <div className="band-panel" role="tabpanel" aria-live="polite">
            {tab === "check" ? (
              <div className="band-check">
                <b>{active.checkQuestion}</b>
                {isDemo ? (
                  <div className="chalk-answer-list band-answer-list" aria-label="Answer trace">
                    {labels.demoTrace.map((answer, index) => (
                      <div key={answer}><i>{index + 1}</i><strong>{answer}</strong><small>✓</small></div>
                    ))}
                  </div>
                ) : showCheckAnswer ? (
                  <p className="chalk-check-answer">{active.checkAnswer}</p>
                ) : (
                  <button type="button" className="chalk-reveal" onClick={onRevealAnswer}>{labels.showAnswer}</button>
                )}
              </div>
            ) : (
              <p>{tab === "important" ? active.explanation : tab === "exam" ? active.examTip : active.relatedKnowledge}</p>
            )}
          </div>
        </div>
        <div className="band-cta">
          {hasQuiz && <button type="button" className="chalk-cta" onClick={onStartQuiz}>{labels.startCheck} <b>›</b></button>}
        </div>
      </div>
    </section>
  );
}
