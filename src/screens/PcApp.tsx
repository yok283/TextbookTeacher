import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BoardStage from "../components/BoardStage";
import StepNav from "../components/StepNav";
import Chalkboard from "../components/Chalkboard";
import ChalkboardQuiz from "../components/ChalkboardQuiz";
import ConnectModal from "../components/ConnectModal";
import StatusPill from "../components/StatusPill";
import { useRoom } from "../hooks/useRoom";
import { useSpeech } from "../hooks/useSpeech";
import { copy } from "../i18n";
import { demoAnalysis, demoAnalysisJa, fallbackAnalysis, fallbackAnalysisJa } from "../data/demoLessons";
import { getRoomId, imageFileToDataUrl, resolveMobileUrl, roomUrl, copyText } from "../lib/session";
import { AnalysisResultSchema, type AnalysisResult, type LessonLanguage, type ServerMessage } from "../types";

export default function PcApp() {
  const roomId = useMemo(getRoomId, []);
  const [language, setLanguage] = useState<LessonLanguage>(() =>
    window.localStorage.getItem("textbook-teacher-language") === "en" ? "en" : "ja");
  const languageRef = useRef(language);
  const [imageUrl, setImageUrl] = useState("/sample-python-textbook.svg");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [source, setSource] = useState<"codex" | "fallback" | null>(null);
  const [status, setStatus] = useState("Ready for the judge demo");
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDemo, setIsDemo] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [showQuiz, setShowQuiz] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [showCheckAnswer, setShowCheckAnswer] = useState(false);
  const [showConnect, setShowConnect] = useState(false);
  const [mobileUrl, setMobileUrl] = useState(() => roomUrl(roomId));
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const { speak, stop: stopSpeech } = useSpeech();
  const labels = copy[language];

  useEffect(() => {
    languageRef.current = language;
    window.localStorage.setItem("textbook-teacher-language", language);
    document.documentElement.lang = language;
  }, [language]);

  const handleMessage = useCallback((message: ServerMessage) => {
    if (message.type === "frame") { setImageUrl(message.dataUrl); setIsDemo(false); }
    if (message.type === "analysis-status") {
      if (message.language && message.language !== languageRef.current) return;
      if (message.status === "processing") {
        stopSpeech();
        setAnalysis(null);
        setActiveIndex(0);
        setShowQuiz(false);
        setSelectedAnswer(null);
      }
      setStatus(message.status === "processing"
        ? "Analyzing the page…"
        : message.status === "complete"
          ? (message.message?.includes("complete") ? "Analysis complete" : message.message ?? "Analysis complete")
          : message.message ?? "Analyzing…");
    }
    if (message.type === "analysis") {
      if (message.language && message.language !== languageRef.current) return;
      const parsed = AnalysisResultSchema.safeParse(message.result);
      setAnalysis(parsed.success ? parsed.data : languageRef.current === "ja" ? fallbackAnalysisJa : fallbackAnalysis);
      setSource(parsed.success ? message.source : "fallback");
      setActiveIndex(0);
      setIsPaused(false);
      setShowQuiz(false);
      setSelectedAnswer(null);
      setStatus(parsed.success && message.source === "codex" ? "Analysis complete" : parsed.success ? "Showing the recapture guide" : "The analysis result could not be verified");
    }
    if (message.type === "error") setStatus(message.message);
  }, [stopSpeech]);

  const { connection, peerPresent, send } = useRoom("pc", roomId, handleMessage);
  useEffect(() => {
    if (connection === "connected") send({ type: "language", roomId, language });
  }, [connection, language, roomId, send]);
  const highlights = analysis?.highlights ?? [];
  const active = highlights[activeIndex];
  const quiz = analysis?.knowledgeCheck;
  const answerIsCorrect = selectedAnswer !== null && selectedAnswer === quiz?.answerIndex;
  const selectedIsMisconception = selectedAnswer !== null
    && quiz?.misconceptionOptionIndex !== null
    && quiz?.misconceptionOptionIndex !== undefined
    && selectedAnswer === quiz.misconceptionOptionIndex;
  const quizEvidenceHighlight = quiz?.evidenceHighlightId
    ? highlights.find((highlight) => highlight.id === quiz.evidenceHighlightId)
    : undefined;
  const quizActiveHighlightId = showQuiz && selectedAnswer !== null
    ? quizEvidenceHighlight?.id
    : active?.id;
  const understandingMap = analysis?.understandingMap ?? [];
  const reviewMap = selectedAnswer === null || answerIsCorrect
    ? understandingMap
    : understandingMap.map((item) =>
      item.status === "mastered" ? item : { ...item, status: item.status === "misconception" ? "misconception" as const : "review" as const });
  const isAnalyzing = /analyz|解析/i.test(status);
  const teacherState = status.includes("failed") || status.includes("could not")
    ? "error" as const
    : active && (status.includes("complete") || isDemo)
      ? isPaused ? "pointing" as const : "speaking" as const
      : isAnalyzing
        ? "thinking" as const
        : active
          ? "pointing" as const
          : "idle" as const;

  useEffect(() => {
    setShowCheckAnswer(false);
  }, [active?.id]);

  useEffect(() => {
    if (!active || !analysis || isPaused || showQuiz) return;
    let disposed = false;
    let advanced = false;
    const narration = isDemo
      ? active.speech
      : language === "ja"
        ? `${active.speech} ポイントは、${active.explanation} 問題では、${active.examTip} よくある間違いは、${active.commonMistake} 関連する知識として、${active.relatedKnowledge}`
        : `${active.speech} The key idea is: ${active.explanation} To solve a check question: ${active.examTip} A common mistake is: ${active.commonMistake} Connect this with: ${active.relatedKnowledge}`;
    const advanceLesson = () => {
      if (disposed || advanced) return;
      advanced = true;
      if (activeIndex < analysis.highlights.length - 1) {
        setActiveIndex((index) => index + 1);
      } else {
        setIsPaused(true);
        if (isDemo && analysis.knowledgeCheck) setShowQuiz(true);
      }
    };
    const demoTimer = isDemo ? window.setTimeout(advanceLesson, 8_000) : undefined;
    void speak(narration, `${language}:${analysis.pageSummary}:${active.id}`, language).then((result) => {
      if (result === "ended") advanceLesson();
    });
    return () => {
      disposed = true;
      if (demoTimer) window.clearTimeout(demoTimer);
      stopSpeech();
    };
  }, [analysis, active?.id, activeIndex, isDemo, isPaused, language, showQuiz, speak, stopSpeech]);

  useEffect(() => {
    let cancelled = false;
    void resolveMobileUrl(roomId).then((url) => {
      if (!cancelled) setMobileUrl(url);
    });
    return () => { cancelled = true; };
  }, [roomId]);

  const runDemo = () => {
    stopSpeech();
    setIsDemo(true);
    setImageUrl("/sample-python-textbook.svg");
    setAnalysis(language === "ja" ? demoAnalysisJa : demoAnalysis);
    setSource(null);
    setStatus(labels.demoStatus);
    setActiveIndex(0);
    setIsPaused(false);
    setShowQuiz(false);
    setSelectedAnswer(null);
  };

  const applyDirectAnalysis = async (dataUrl: string, requestedLanguage: LessonLanguage = language) => {
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl, language: requestedLanguage }),
      });
      if (!response.ok) throw new Error("analysis request failed");
      const payload = await response.json() as { result: AnalysisResult; source: "codex" | "fallback" };
      handleMessage({ type: "analysis", result: payload.result, source: payload.source, language: requestedLanguage });
    } catch {
      setStatus("Could not reach the analysis server. Check the connection and try again.");
    }
  };

  const handlePcImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await imageFileToDataUrl(file);
      stopSpeech();
      setImageUrl(dataUrl);
      setIsDemo(false);
      setAnalysis(null);
      setSource(null);
      setStatus("Analyzing the page…");
      setShowQuiz(false);
      setSelectedAnswer(null);
      const sent = send({ type: "analyze", roomId, dataUrl, language });
      if (!sent) void applyDirectAnalysis(dataUrl, language);
    } catch {
      setStatus("The image could not be loaded. Choose a JPEG, PNG, or WebP file.");
    }
  };

  const changeLanguage = (nextLanguage: LessonLanguage) => {
    if (nextLanguage === language) return;
    stopSpeech();
    setLanguage(nextLanguage);
    languageRef.current = nextLanguage;
    send({ type: "language", roomId, language: nextLanguage });

    if (isDemo) {
      setAnalysis(nextLanguage === "ja" ? demoAnalysisJa : demoAnalysis);
      setStatus(copy[nextLanguage].demoStatus);
      setActiveIndex(0);
      setIsPaused(false);
      setShowQuiz(false);
      setSelectedAnswer(null);
      return;
    }

    if (analysis && imageUrl.startsWith("data:")) {
      setAnalysis(null);
      setSource(null);
      setStatus(copy[nextLanguage].reanalyzeStatus);
      setActiveIndex(0);
      setShowQuiz(false);
      setSelectedAnswer(null);
      const sent = send({ type: "analyze", roomId, dataUrl: imageUrl, language: nextLanguage });
      if (!sent) void applyDirectAnalysis(imageUrl, nextLanguage);
    }
  };

  const moveToHighlight = (index: number) => {
    stopSpeech();
    setShowQuiz(false);
    setSelectedAnswer(null);
    setActiveIndex(Math.max(0, Math.min(highlights.length - 1, index)));
    setIsPaused(false);
  };

  const togglePlayback = () => {
    if (!active) return;
    if (!isPaused) stopSpeech();
    setIsPaused((paused) => !paused);
  };

  useEffect(() => {
    const handleKeyboard = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (showQuiz || !active || target?.matches("input, textarea, select, button")) return;
      if (event.key === "ArrowLeft" && activeIndex > 0) {
        event.preventDefault();
        moveToHighlight(activeIndex - 1);
      } else if (event.key === "ArrowRight" && activeIndex < highlights.length - 1) {
        event.preventDefault();
        moveToHighlight(activeIndex + 1);
      } else if (event.key === " ") {
        event.preventDefault();
        togglePlayback();
      }
    };
    window.addEventListener("keydown", handleKeyboard);
    return () => window.removeEventListener("keydown", handleKeyboard);
  }, [active?.id, activeIndex, highlights.length, isPaused, showQuiz, stopSpeech]);

  const startQuiz = () => {
    stopSpeech();
    setShowQuiz(true);
    setSelectedAnswer(null);
    setIsPaused(true);
  };

  const selectAnswer = (index: number) => {
    if (!quiz || selectedAnswer !== null) return;
    setSelectedAnswer(index);
    const feedback = language === "ja"
      ? index === quiz.answerIndex
        ? `正解です。${quiz.explanation}`
        : `${quiz.detectedMisconception ? `この答えから考えられる誤解は、${quiz.detectedMisconception}。` : "もう一度考えてみましょう。"}正解は${quiz.options[quiz.answerIndex]}です。${quiz.reteachExplanation ?? quiz.explanation}`
      : index === quiz.answerIndex
        ? `Correct. ${quiz.explanation}`
        : `${quiz.detectedMisconception ? `That answer suggests this misconception: ${quiz.detectedMisconception}.` : "Not quite."} The correct answer is ${quiz.options[quiz.answerIndex]}. ${quiz.reteachExplanation ?? quiz.explanation}`;
    void speak(feedback, `${language}:${analysis?.pageSummary}:quiz:${index}`, language);
  };

  const shareMobileLink = async () => { await copyText(mobileUrl); setShowConnect(true); };

  const guideActive = Boolean(quizActiveHighlightId)
    && (!showQuiz || selectedAnswer !== null)
    && (teacherState === "pointing" || teacherState === "speaking");

  return (
    <div className="app-shell pc-shell">
      <header className="pc-topbar">
        <div className="brand"><span className="brand-mark">T</span><span>Textbook Teacher</span><small>GROUNDED AI TUTOR</small></div>
        <div className="pc-topbar-status" aria-live="polite">
          <div className="pc-lesson-status">
            <span className={`status-orb ${analysis ? "ready" : isAnalyzing ? "busy" : ""}`} />
            <span className="pc-lesson-status-copy">
              <span>{status}</span>
              {(source || isDemo) && <small>{isDemo ? "DEMO" : source === "codex" ? "CODEX AI" : "RETRY GUIDE"}</small>}
            </span>
          </div>
          <span className="pc-topbar-meta" title={isDemo ? labels.metaDemo : imageUrl.startsWith("data:") ? labels.metaCaptured : labels.metaPair}>
            {isDemo ? labels.metaDemo : imageUrl.startsWith("data:") ? labels.metaCaptured : labels.metaPair}
          </span>
        </div>
        <nav className="pc-topbar-tools" aria-label="Lesson controls">
          <div className="language-toggle" role="group" aria-label="Explanation language">
            <button type="button" className={language === "ja" ? "active" : ""} onClick={() => changeLanguage("ja")} aria-pressed={language === "ja"}>日本語</button>
            <button type="button" className={language === "en" ? "active" : ""} onClick={() => changeLanguage("en")} aria-pressed={language === "en"}>English</button>
          </div>
          <span className="pc-tool-divider" aria-hidden="true" />
          <div className="pc-tool-group pc-connection-tools">
            <StatusPill tone={connection === "connected" ? "green" : connection === "connecting" ? "amber" : "red"}>
              {connection === "connected" ? "Connected" : connection === "connecting" ? "Connecting" : "Reconnecting"}
            </StatusPill>
            <span className="peer-label">Phone {peerPresent ? "connected" : "waiting"}</span>
            <button className="button button-secondary" onClick={shareMobileLink}>{labels.pair}</button>
          </div>
          <span className="pc-tool-divider" aria-hidden="true" />
          <div className="pc-tool-group pc-lesson-tools">
            <input ref={uploadInputRef} type="file" accept="image/*" hidden onChange={handlePcImageUpload} />
            <button className="button button-secondary" onClick={() => uploadInputRef.current?.click()}>{labels.upload}</button>
            <button className="button button-primary" onClick={runDemo}>{labels.demo}</button>
          </div>
        </nav>
      </header>

      <BoardStage
        imageUrl={imageUrl}
        highlights={highlights}
        activeId={quizActiveHighlightId}
        zoomLabel={labels.zoomPassage}
        teacherState={teacherState}
        thinkingLabel={labels.thinkingTitle}
        guideActive={guideActive}
        boardBadge={<StatusPill tone={isDemo ? "amber" : peerPresent ? "green" : "gray"}>{isDemo ? "JUDGE DEMO" : peerPresent ? "PHONE LIVE" : "WAITING FOR PHONE"}</StatusPill>}
        stepNav={(
          <StepNav
            labels={labels}
            count={highlights.length}
            activeIndex={activeIndex}
            isPaused={isPaused}
            disabled={!active}
            onSelect={moveToHighlight}
            onTogglePlayback={togglePlayback}
          />
        )}
      />

      {showQuiz && quiz ? (
        <ChalkboardQuiz
          labels={labels}
          quiz={quiz}
          selectedAnswer={selectedAnswer}
          answerIsCorrect={answerIsCorrect}
          selectedIsMisconception={selectedIsMisconception}
          evidenceHighlight={quizEvidenceHighlight}
          reviewMap={reviewMap}
          onSelectAnswer={selectAnswer}
          onReview={() => { setShowQuiz(false); setSelectedAnswer(null); moveToHighlight(0); }}
        />
      ) : (
        <Chalkboard
          labels={labels}
          active={active}
          activeIndex={activeIndex}
          isDemo={isDemo}
          hasQuiz={Boolean(quiz)}
          showCheckAnswer={showCheckAnswer}
          onRevealAnswer={() => setShowCheckAnswer(true)}
          onStartQuiz={startQuiz}
        />
      )}

      {showConnect && <ConnectModal roomId={roomId} mobileUrl={mobileUrl} onClose={() => setShowConnect(false)} />}
    </div>
  );
}
