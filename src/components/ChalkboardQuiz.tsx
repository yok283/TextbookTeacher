import type { AnalysisResult, Highlight } from "../types";
import type { Labels } from "../i18n";

type Quiz = NonNullable<AnalysisResult["knowledgeCheck"]>;
type MapItem = AnalysisResult["understandingMap"][number];

type Props = {
  labels: Labels;
  quiz: Quiz;
  selectedAnswer: number | null;
  answerIsCorrect: boolean;
  selectedIsMisconception: boolean;
  evidenceHighlight: Highlight | undefined;
  reviewMap: MapItem[];
  onSelectAnswer: (index: number) => void;
  onReview: () => void;
};

export default function ChalkboardQuiz({ labels, quiz, selectedAnswer, answerIsCorrect, selectedIsMisconception, evidenceHighlight, reviewMap, onSelectAnswer, onReview }: Props) {
  const reteachLabel = quiz.reteachStrategy === "diagram"
    ? labels.reteachDiagram
    : quiz.reteachStrategy === "analogy"
      ? labels.reteachAnalogy
      : labels.reteachShort;
  return (
    <section className="chalkboard chalkboard-quiz" aria-label="Knowledge check">
      <div className="chalkboard-quiz-layout">
        <div className="chalkboard-quiz-lead">
          <span className="chalk-label">{labels.quickCheck}</span>
          <h2>{quiz.question}</h2>
          <p>{labels.quizLead}</p>
          <button className="chalk-review" onClick={onReview}>{labels.review}</button>
        </div>
        <div className="chalkboard-quiz-options">
          {quiz.options.map((option, index) => {
            const isCorrect = selectedAnswer !== null && index === quiz.answerIndex;
            const isWrong = selectedAnswer === index && index !== quiz.answerIndex;
            return (
              <button
                key={option}
                className={`chalk-quiz-option ${isCorrect ? "correct" : ""} ${isWrong ? "wrong" : ""}`}
                onClick={() => onSelectAnswer(index)}
                disabled={selectedAnswer !== null}
              >
                <span>{String.fromCharCode(65 + index)}</span>{option}
              </button>
            );
          })}
        </div>
        <div className={`chalkboard-quiz-feedback ${selectedAnswer === null ? "waiting" : answerIsCorrect ? "correct" : "wrong"}`}>
          <span className="chalk-label">{labels.feedback}</span>
          {selectedAnswer === null ? (
            <>
              <p>{labels.chooseAnswer}</p>
              {quiz.kind === "misconception" && <small>{labels.misconceptionNote}</small>}
            </>
          ) : (
            <>
              <strong>{answerIsCorrect ? labels.quizCorrectHead : selectedIsMisconception ? labels.quizMisconceptionHead : labels.quizWrongHead}</strong>
              {answerIsCorrect ? (
                <p>{quiz.explanation}</p>
              ) : (
                <>
                  {quiz.detectedMisconception && <p><b>{labels.diagnosisLabel}</b> {quiz.detectedMisconception}</p>}
                  <p><b>{reteachLabel}:</b> {quiz.reteachExplanation ?? quiz.explanation}</p>
                </>
              )}
              <div className="grounding-note">
                <span>{quiz.confidence === "low" || quiz.needsReview ? labels.reviewNeeded : labels.sourceGrounded}</span>
                <p>{evidenceHighlight ? `${labels.evidenceLabel}: “${evidenceHighlight.text}”` : labels.evidenceFallback}</p>
              </div>
              {reviewMap.length > 0 && (
                <div className="understanding-map" aria-label="Understanding map">
                  {reviewMap.slice(0, 4).map((item) => (
                    <div key={`${item.concept}-${item.evidence}`} className={`map-item map-${item.status}`}>
                      <span>{item.status === "mastered" ? labels.mapMastered : item.status === "misconception" ? labels.mapMisconception : labels.mapReview}</span>
                      <b>{item.concept}</b>
                      <small>{item.evidence}</small>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
