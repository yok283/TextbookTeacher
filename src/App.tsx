import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import PageViewer from "./components/PageViewer";
import Teacher from "./components/Teacher";
import GuideLine from "./components/GuideLine";
import StatusPill from "./components/StatusPill";
import { AnalysisResultSchema, type AnalysisResult, type ServerMessage } from "./types";

const demoAnalysis: AnalysisResult = {
  pageSummary: "Python uses if, elif, and else to choose one path based on a condition.",
  learningGoal: "Predict which branch a Python conditional will run",
  successCriteria: "Trace the conditions from top to bottom and explain why exactly one message is printed",
  highlights: [
    {
      id: "python-if",
      type: "underline",
      importance: "high",
      text: "if temperature >= 30:",
      reason: "The first decision in the chain",
      explanation: "Python checks this condition first. If it is true, the indented line below runs and the rest of this chain is skipped.",
      examTip: "Trace a conditional from the top. Stop as soon as the first true branch is found.",
      relatedKnowledge: "The colon starts the branch, and indentation shows which statements belong to it.",
      commonMistake: "Do not read every true-looking branch independently. An if–elif–else chain selects only the first matching branch.",
      checkQuestion: "What happens when temperature is 32?",
      checkAnswer: "The program prints Hot, then skips the elif and else branches.",
      speech: "Start with the if statement. Python tests whether temperature is at least thirty.",
      boundingBox: { x: 0.083, y: 0.268, width: 0.372, height: 0.06 },
      sourceBlockId: "code-if",
    },
    {
      id: "python-elif",
      type: "marker",
      importance: "high",
      text: "elif temperature >= 20:",
      reason: "Order controls which branch wins",
      explanation: "Elif means “otherwise, if.” Python checks it only when the earlier if condition was false.",
      examTip: "For temperature 25, the first test is false and this second test is true, so the output is Warm.",
      relatedKnowledge: "Put the most specific or highest threshold first so a broader condition does not catch the value too early.",
      commonMistake: "If “temperature >= 20” came first, a temperature of 32 would print Warm and never reach a later >= 30 test.",
      checkQuestion: "Why is the elif branch checked for temperature 25?",
      checkAnswer: "Because 25 is not at least 30, so Python continues to the next condition.",
      speech: "Next comes elif, which Python checks only if the first condition was false.",
      boundingBox: { x: 0.083, y: 0.39, width: 0.43, height: 0.06 },
      sourceBlockId: "code-elif",
    },
    {
      id: "python-else",
      type: "callout",
      importance: "medium",
      text: "else:",
      reason: "The fallback for every remaining case",
      explanation: "Else has no condition. It runs only when every condition above it is false.",
      examTip: "A value below 20 reaches else, so the example prints Cool.",
      relatedKnowledge: "Else is optional, but it is useful when the program needs a safe default path.",
      commonMistake: "Do not add a condition after else. Use another elif when you need one more test.",
      checkQuestion: "Which temperatures reach the else branch?",
      checkAnswer: "Any temperature below 20 reaches else in this program.",
      speech: "Finally, else catches every value that did not match an earlier condition.",
      boundingBox: { x: 0.083, y: 0.512, width: 0.105, height: 0.06 },
      sourceBlockId: "code-else",
    },
  ],
  knowledgeCheck: {
    kind: "application",
    question: "What does the program print when temperature = 25?",
    options: ["Hot", "Warm", "Cool"],
    answerIndex: 1,
    explanation: "25 fails the >= 30 test, then passes the >= 20 test, so Python prints Warm.",
    misconceptionOptionIndex: 2,
    detectedMisconception: "The learner may be treating else as the default without checking the elif condition first.",
    reteachStrategy: "short-explanation",
    reteachExplanation: "Walk from the top: 25 >= 30 is false; 25 >= 20 is true. Stop there and print Warm.",
    evidenceHighlightId: "python-elif",
    confidence: "high",
    needsReview: false,
  },
  understandingMap: [
    { concept: "Top-to-bottom evaluation", status: "mastered", evidence: "Checked with a concrete input" },
    { concept: "First matching branch", status: "review", evidence: "Explain why later branches are skipped" },
    { concept: "Condition order", status: "review", evidence: "Compare high and broad thresholds" },
    { concept: "Else fallback", status: "mastered", evidence: "Identified the remaining range" },
  ],
};

// Do not invent a subject when image analysis is unavailable.
const fallbackAnalysis: AnalysisResult = {
  pageSummary: "We could not read this textbook page.",
  learningGoal: "Capture a textbook image that the tutor can read",
  successCriteria: "Send an image with all four page corners and clear, legible text",
  highlights: [
    { id: "unreadable-page", type: "callout", importance: "low", text: "Page not readable", reason: "The image analysis could not be completed", explanation: "Make sure the whole textbook page is visible, then try the analysis again.", examTip: "Retake the photo from a distance where the text is sharp and readable.", relatedKnowledge: "Including all four page corners also improves highlight placement.", commonMistake: "A close-up of only one section can hide the context needed to explain the page accurately.", checkQuestion: "Can you see all four corners and read the text?", checkAnswer: "If the corners and text are clear, the image is ready to analyze.", speech: "I cannot read this page yet. Please show the whole textbook page clearly and try again.", boundingBox: null, sourceBlockId: null },
  ],
  knowledgeCheck: null,
  understandingMap: [
    { concept: "Readable source image", status: "review", evidence: "The page or its text could not be verified" },
  ],
};

type Role = "pc" | "mobile";
type Connection = "connecting" | "connected" | "offline";
type InsightTab = "important" | "exam" | "related";

const impactStats = [
  { value: "30s", label: "photo to mini-lesson" },
  { value: "3x", label: "explain, point, check" },
  { value: "0", label: "setup for demo mode" },
];

const lessonSignals = [
  "Grounded to the photographed page",
  "Teacher narration with visual pointing",
  "Quiz closes the learning loop",
];

function getRoomId() { return new URLSearchParams(window.location.search).get("room")?.toUpperCase() || Math.random().toString(36).slice(2, 8).toUpperCase(); }
function isPhoneLike() {
  return /Android|iPhone|iPad|iPod|Windows Phone/i.test(navigator.userAgent)
    || (navigator.maxTouchPoints > 1 && window.matchMedia("(max-width: 700px)").matches);
}
function getRole(): Role | null {
  const path = window.location.pathname.toLowerCase();
  if (path.includes("mobile")) return "mobile";
  if (path.includes("pc") || path.includes("teacher")) return "pc";
  return isPhoneLike() && new URLSearchParams(window.location.search).has("room") ? "mobile" : null;
}
function roomUrl(roomId: string) { return `${window.location.origin}/mobile?room=${roomId}`; }

async function copyText(value: string) {
  try {
    await navigator.clipboard?.writeText(value);
    return;
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }
}

async function imageFileToDataUrl(file: File) {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file.");
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("The image could not be loaded."));
      element.src = objectUrl;
    });
    const maxDimension = 1600;
    const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function resolveMobileUrl(roomId: string) {
  const fallback = roomUrl(roomId);
  const localHost = ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname);
  if (!localHost) return fallback;

  try {
    const response = await fetch("/api/network-info");
    if (!response.ok) return fallback;
    const data = await response.json() as { addresses?: string[]; serverPort?: number; securePort?: number };
    const address = data.addresses?.[0];
    if (!address) return fallback;
    const url = new URL(`/mobile?room=${encodeURIComponent(roomId)}`, window.location.origin);
    url.hostname = address;
    if (data.securePort) {
      url.protocol = "https:";
      url.port = String(data.securePort);
    } else if (!url.port && data.serverPort) {
      url.port = String(data.serverPort);
    }
    return url.toString();
  } catch {
    return fallback;
  }
}

function useRoom(role: Role, roomId: string, onMessage: (message: ServerMessage) => void) {
  const socketRef = useRef<WebSocket | null>(null);
  const [connection, setConnection] = useState<Connection>("connecting");
  const [peerPresent, setPeerPresent] = useState(false);
  useEffect(() => {
    let disposed = false;
    let timer: number | undefined;
    const connect = () => {
      if (disposed) return;
      setConnection("connecting");
      const protocol = window.location.protocol === "https:" ? "wss" : "ws";
      const socket = new WebSocket(`${protocol}://${window.location.host}/ws`);
      socketRef.current = socket;
      socket.onopen = () => socket.send(JSON.stringify({ type: "join", roomId, role }));
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as ServerMessage;
          if (message.type === "joined") { setConnection("connected"); setPeerPresent(message.peerPresent); }
          if (message.type === "peer") setPeerPresent(message.connected && message.role !== role);
          onMessage(message);
        } catch {
          setConnection("offline");
        }
      };
      socket.onerror = () => setConnection("offline");
      socket.onclose = () => {
        if (disposed) return;
        setConnection("offline");
        timer = window.setTimeout(connect, 1800);
      };
    };
    connect();
    return () => {
      disposed = true;
      if (timer) window.clearTimeout(timer);
      socketRef.current?.close();
    };
  }, [role, roomId, onMessage]);
  const send = useCallback((payload: object) => {
    if (socketRef.current?.readyState !== WebSocket.OPEN) return false;
    socketRef.current.send(JSON.stringify(payload));
    return true;
  }, []);
  return { connection, peerPresent, send };
}

function useSpeech() {
  type SpeechResult = "ended" | "cancelled" | "error" | "unavailable";
  const playedKey = useRef("");
  const settleRef = useRef<((result: SpeechResult) => void) | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const stop = useCallback(() => {
    playedKey.current = "";
    settleRef.current?.("cancelled");
    settleRef.current = null;
    utteranceRef.current = null;
    window.speechSynthesis?.cancel();
  }, []);
  const speak = useCallback((text: string, key = text): Promise<SpeechResult> => {
    if (!text || playedKey.current === key) return Promise.resolve("cancelled");
    stop();
    playedKey.current = key;
    if (!("speechSynthesis" in window)) return Promise.resolve("unavailable");

    return new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(text);
      let settled = false;
      const settle = (result: SpeechResult) => {
        if (settled) return;
        settled = true;
        if (settleRef.current === settle) settleRef.current = null;
        if (utteranceRef.current === utterance) utteranceRef.current = null;
        if (result === "error") playedKey.current = "";
        resolve(result);
      };
      settleRef.current = settle;
      utteranceRef.current = utterance;
      utterance.lang = "en-US";
      utterance.rate = 0.94;
      utterance.pitch = 1.02;
      utterance.voice = window.speechSynthesis.getVoices().find((voice) => voice.lang === "en-US")
        ?? window.speechSynthesis.getVoices().find((voice) => voice.lang.startsWith("en"))
        ?? null;
      utterance.onend = () => settle("ended");
      utterance.onerror = (event) => settle(
        event.error === "canceled" || event.error === "interrupted" ? "cancelled" : "error",
      );
      window.speechSynthesis.speak(utterance);
    });
  }, [stop]);
  return { speak, stop };
}

function Header({ role, roomId, connection, peerPresent, onHome }: { role: Role; roomId: string; connection: Connection; peerPresent: boolean; onHome?: () => void }) {
  return <header className="topbar"><div className="brand"><span className="brand-mark">T</span><span>Textbook Teacher</span><small>GROUNDED AI TUTOR</small></div><div className="topbar-center"><span className="room-label">ROOM</span><strong>{roomId}</strong>{onHome && <button className="link-button" onClick={onHome}>Change role</button>}</div><div className="topbar-status"><StatusPill tone={connection === "connected" ? "green" : connection === "connecting" ? "amber" : "red"}>{connection === "connected" ? "Connected" : connection === "connecting" ? "Connecting" : "Reconnecting"}</StatusPill>{role === "pc" && <span className="peer-label">Phone {peerPresent ? "connected" : "waiting"}</span>}</div></header>;
}

function Landing() {
  const roomId = getRoomId();
  return (
    <main className="landing">
      <img className="landing-hero-image" src="/textbook-teacher-hero.png" alt="" aria-hidden="true" />
      <div className="landing-shade" />
      <section className="landing-copy" aria-labelledby="landing-title">
        <div className="landing-kicker">AI TUTOR FOR REAL TEXTBOOKS</div>
        <h1 id="landing-title">Textbook Teacher</h1>
        <p>Point a phone at any textbook page. The app finds what matters, explains it aloud, points to the source, and turns the moment into a quick check for mastery.</p>
        <div className="impact-row" aria-label="Product impact">
          {impactStats.map((stat) => <span key={stat.label}><b>{stat.value}</b>{stat.label}</span>)}
        </div>
        <div className="signal-list" aria-label="Experience highlights">
          {lessonSignals.map((signal) => <span key={signal}>{signal}</span>)}
        </div>
        <div className="role-cards">
          <a className="role-card role-card-pc" href={`/pc?room=${roomId}`}><span className="role-icon">01</span><strong>Launch Judge Demo</strong><small>Run the full lesson loop on desktop</small><b>Start</b></a>
          <a className="role-card role-card-mobile" href={`/mobile?room=${roomId}`}><span className="role-icon">02</span><strong>Connect Phone</strong><small>Scan a real textbook into the room</small><b>Pair</b></a>
        </div>
        <div className="landing-note"><span /> Demo mode works without an API key. Live analysis uses ChatGPT auth.</div>
      </section>
      <section className="landing-preview" aria-label="Textbook Teacher lesson preview">
        <div className="preview-top"><span><i /> LIVE LESSON</span><strong>PYTHON · CONDITIONALS</strong></div>
        <div className="preview-content">
          <div className="preview-page">
            <img src="/sample-python-textbook.svg" alt="" />
            <span className="preview-highlight preview-highlight-one" />
            <span className="preview-highlight preview-highlight-two" />
          </div>
          <div className="preview-teacher">
            <span>Start with the<br /><b>first condition!</b></span>
            <img src="/teacher/hikari-pointing.png" alt="" />
          </div>
        </div>
        <div className="preview-flow"><span className="done">Find</span><i /><span className="active">Understand</span><i /><span>Check</span></div>
      </section>
    </main>
  );
}

function MobileQrCode({ value }: { value: string }) {
  const [dataUrl, setDataUrl] = useState("");
  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(value, { width: 220, margin: 1, errorCorrectionLevel: "M", color: { dark: "#15203b", light: "#ffffff" } })
      .then((nextDataUrl) => { if (!cancelled) setDataUrl(nextDataUrl); })
      .catch(() => { if (!cancelled) setDataUrl(""); });
    return () => { cancelled = true; };
  }, [value]);
  return dataUrl ? <img className="connect-qr" src={dataUrl} alt="QR code for connecting a phone" /> : <div className="connect-qr-loading" aria-label="Generating QR code">Generating QR code…</div>;
}

function PcApp() {
  const roomId = useMemo(getRoomId, []);
  const [imageUrl, setImageUrl] = useState("/sample-python-textbook.svg");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [source, setSource] = useState<"codex" | "fallback" | null>(null);
  const [status, setStatus] = useState("Ready for the judge demo");
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDemo, setIsDemo] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [showQuiz, setShowQuiz] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [insightTab, setInsightTab] = useState<InsightTab>("important");
  const [showCheckAnswer, setShowCheckAnswer] = useState(false);
  const [llmReady, setLlmReady] = useState<boolean | null>(null);
  const [llmModel, setLlmModel] = useState("GPT-5.6 Sol");
  const [showConnect, setShowConnect] = useState(false);
  const [mobileUrl, setMobileUrl] = useState(() => roomUrl(roomId));
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const { speak, stop: stopSpeech } = useSpeech();

  const handleMessage = useCallback((message: ServerMessage) => {
    if (message.type === "frame") { setImageUrl(message.dataUrl); setIsDemo(false); }
    if (message.type === "analysis-status") {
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
      const parsed = AnalysisResultSchema.safeParse(message.result);
      setAnalysis(parsed.success ? parsed.data : fallbackAnalysis);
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
      item.status === "mastered" ? item : { ...item, status: item.status === "misconception" ? "misconception" : "review" });
  const teacherState = status.includes("failed") || status.includes("could not")
    ? "error"
    : active && (status.includes("complete") || isDemo)
      ? isPaused ? "pointing" : "speaking"
      : status.includes("Analyz")
        ? "thinking"
        : active
          ? "pointing"
          : "idle";

  useEffect(() => {
    setInsightTab("important");
    setShowCheckAnswer(false);
  }, [active?.id]);

  useEffect(() => {
    if (!active || !analysis || isPaused || showQuiz) return;
    let disposed = false;
    let advanced = false;
    const narration = isDemo
      ? active.speech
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
    void speak(narration, `${analysis.pageSummary}:${active.id}`).then((result) => {
      if (result === "ended") advanceLesson();
    });
    return () => {
      disposed = true;
      if (demoTimer) window.clearTimeout(demoTimer);
      stopSpeech();
    };
  }, [analysis, active?.id, activeIndex, isDemo, isPaused, showQuiz, speak, stopSpeech]);

  useEffect(() => {
    let cancelled = false;
    void resolveMobileUrl(roomId).then((url) => {
      if (!cancelled) setMobileUrl(url);
    });
    return () => { cancelled = true; };
  }, [roomId]);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/health")
      .then((response) => response.json())
      .then((health: { llm?: { ready?: boolean; authMode?: string; model?: string } }) => {
        if (cancelled) return;
        setLlmReady(health.llm?.ready === true && health.llm?.authMode === "chatgpt");
        if (health.llm?.model) {
          setLlmModel(health.llm.model === "gpt-5.6-sol" ? "GPT-5.6 Sol" : health.llm.model);
        }
      })
      .catch(() => { if (!cancelled) setLlmReady(false); });
    return () => { cancelled = true; };
  }, []);

  const runDemo = () => {
    stopSpeech();
    setIsDemo(true);
    setImageUrl("/sample-python-textbook.svg");
    setAnalysis(demoAnalysis);
    setSource(null);
    setStatus("Playing the English demo lesson");
    setActiveIndex(0);
    setIsPaused(false);
    setShowQuiz(false);
    setSelectedAnswer(null);
  };

  const applyDirectAnalysis = async (dataUrl: string) => {
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl }),
      });
      if (!response.ok) throw new Error("analysis request failed");
      const payload = await response.json() as { result: AnalysisResult; source: "codex" | "fallback" };
      handleMessage({ type: "analysis", result: payload.result, source: payload.source });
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
      const sent = send({ type: "analyze", roomId, dataUrl });
      if (!sent) void applyDirectAnalysis(dataUrl);
    } catch {
      setStatus("The image could not be loaded. Choose a JPEG, PNG, or WebP file.");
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
    const feedback = index === quiz.answerIndex
      ? `Correct. ${quiz.explanation}`
      : `${quiz.detectedMisconception ? `That answer suggests this misconception: ${quiz.detectedMisconception}.` : "Not quite."} The correct answer is ${quiz.options[quiz.answerIndex]}. ${quiz.reteachExplanation ?? quiz.explanation}`;
    void speak(feedback, `${analysis?.pageSummary}:quiz:${index}`);
  };

  const shareMobileLink = async () => { await copyText(mobileUrl); setShowConnect(true); };
  return (
    <div className="app-shell pc-shell">
      <Header role="pc" roomId={roomId} connection={connection} peerPresent={peerPresent} onHome={() => { window.location.href = "/"; }} />
      <main className="pc-main">
        <section className="control-strip">
          <div className="lesson-bar-copy">
            <div className="eyebrow"><span className="live-dot" /> LIVE LESSON</div>
            <h1>{analysis?.pageSummary ?? "Show a textbook page to begin Hikari's lesson."}</h1>
          </div>
          <div className="lesson-progress-compact" aria-label="Lesson progress">
            <span className={analysis ? "done" : "active"}><b>1</b> Find</span>
            <i />
            <span className={analysis && !showQuiz ? "active" : analysis ? "done" : ""}><b>2</b> Understand</span>
            <i />
            <span className={showQuiz ? "active" : ""}><b>3</b> Check</span>
          </div>
          <div className="toolbar">
            <span className={`subscription-badge ${llmReady === true ? "ready" : llmReady === false ? "error" : ""}`}>
              <i />{llmReady === true ? `${llmModel} + ChatGPT` : llmReady === false ? "ChatGPT sign-in required" : "Checking sign-in"}
            </span>
            <input ref={uploadInputRef} type="file" accept="image/*" hidden onChange={handlePcImageUpload} />
            <button className="button button-secondary" onClick={() => uploadInputRef.current?.click()}>Upload page</button>
            <button className="button button-secondary" onClick={shareMobileLink}>Pair phone</button>
            <button className="button button-primary" onClick={runDemo}>Run 30s demo</button>
          </div>
        </section>

        <section className={`workspace classroom-workspace ${showQuiz ? "is-quiz" : ""}`}>
          <GuideLine targetId={quizActiveHighlightId} active={Boolean(quizActiveHighlightId) && (!showQuiz || selectedAnswer !== null) && (teacherState === "pointing" || teacherState === "speaking")} />
          <div className="classroom-stage">
            <section className="smartboard-panel">
              <div className="smartboard-heading">
                <div>
                  <span className="panel-kicker">LIVE SOURCE BOARD</span>
                  <h2>Key textbook passage</h2>
                </div>
                <StatusPill tone={isDemo ? "amber" : peerPresent ? "green" : "gray"}>{isDemo ? "JUDGE DEMO" : peerPresent ? "PHONE LIVE" : "WAITING FOR PHONE"}</StatusPill>
              </div>
              <div className="smartboard-screen">
                <PageViewer imageUrl={imageUrl} highlights={highlights} activeId={quizActiveHighlightId} />
              </div>
            </section>

            <aside className="teacher-presence">
              <div className="teacher-presence-head">
                <div><span className="panel-kicker">LIVE TUTOR</span><h2>Hikari</h2></div>
                <span className="teacher-mood">{showQuiz ? "CHECKING" : active ? "TEACHING" : "READY"}</span>
              </div>
              <div className="teacher-presence-art">
                <Teacher state={teacherState} />
              </div>
              <div className="teacher-presence-caption">
                <span>{active ? `POINT ${activeIndex + 1}` : "READY"}</span>
                <b>{active ? "Teaching from the source" : "Waiting for a page"}</b>
              </div>
            </aside>
          </div>

          <section className="chalkboard" aria-label={showQuiz ? "Knowledge check" : "Tutor explanation"}>
            {showQuiz && quiz ? (
              <div className="chalkboard-quiz-layout">
                <div className="chalkboard-quiz-lead">
                  <span className="chalk-label">QUICK CHECK</span>
                  <h2>{quiz.question}</h2>
                  <p>Use the tutor's explanation and choose the best answer.</p>
                  <button className="chalk-review" onClick={() => { setShowQuiz(false); setSelectedAnswer(null); moveToHighlight(0); }}>Review lesson</button>
                </div>
                <div className="chalkboard-quiz-options">
                  {quiz.options.map((option, index) => {
                    const isCorrect = selectedAnswer !== null && index === quiz.answerIndex;
                    const isWrong = selectedAnswer === index && index !== quiz.answerIndex;
                    return (
                      <button
                        key={option}
                        className={`chalk-quiz-option ${isCorrect ? "correct" : ""} ${isWrong ? "wrong" : ""}`}
                        onClick={() => selectAnswer(index)}
                        disabled={selectedAnswer !== null}
                      >
                        <span>{String.fromCharCode(65 + index)}</span>{option}
                      </button>
                    );
                  })}
                </div>
                <div className={`chalkboard-quiz-feedback ${selectedAnswer === null ? "waiting" : answerIsCorrect ? "correct" : "wrong"}`}>
                  <span className="chalk-label">TUTOR FEEDBACK</span>
                  {selectedAnswer === null ? (
                    <>
                      <p>Choose an answer and Hikari will explain the reasoning.</p>
                      {quiz.kind === "misconception" && <small>This checks your mental model, not simple copying.</small>}
                    </>
                  ) : (
                    <>
                      <strong>{answerIsCorrect ? "Correct — you traced the program accurately." : selectedIsMisconception ? "We found a misconception. Let's reframe it." : "Not quite. Let's return to the evidence."}</strong>
                      {answerIsCorrect ? (
                        <p>{quiz.explanation}</p>
                      ) : (
                        <>
                          {quiz.detectedMisconception && <p><b>Diagnosis:</b> {quiz.detectedMisconception}</p>}
                          <p><b>{quiz.reteachStrategy === "diagram" ? "Visual explanation" : quiz.reteachStrategy === "analogy" ? "New analogy" : "Short explanation"}:</b> {quiz.reteachExplanation ?? quiz.explanation}</p>
                        </>
                      )}
                      <div className="grounding-note">
                        <span>{quiz.confidence === "low" || quiz.needsReview ? "REVIEW NEEDED" : "SOURCE GROUNDED"}</span>
                        <p>{quizEvidenceHighlight ? `Evidence: “${quizEvidenceHighlight.text}”` : "Evidence: highlighted passage on the page"}</p>
                      </div>
                      {reviewMap.length > 0 && (
                        <div className="understanding-map" aria-label="Understanding map">
                          {reviewMap.slice(0, 4).map((item) => (
                            <div key={`${item.concept}-${item.evidence}`} className={`map-item map-${item.status}`}>
                              <span>{item.status === "mastered" ? "MASTERED" : item.status === "misconception" ? "MISCONCEPTION" : "REVIEW"}</span>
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
            ) : active ? (
              <div className="chalkboard-lesson-layout">
                <div className="chalkboard-summary" aria-live="polite">
                  <div className="chalkboard-summary-heading">
                    <span className="chalk-label">POINT {activeIndex + 1}</span>
                    <h2>{active.speech.replace(/^This is important[.:]\s*/i, "")}</h2>
                  </div>
                  <div className="chalkboard-summary-body">
                    <img className="chalk-leaf" src="/chalk-leaf.png" alt="" aria-hidden="true" />
                    <div className="chalkboard-summary-copy">
                      <b>{active.reason}</b>
                      <p>{active.explanation}</p>
                      <small className="source-chip">SOURCE: {active.text}</small>
                    </div>
                  </div>
                </div>
                <div className="chalkboard-insights">
                  <div className="chalk-tabs" role="tablist" aria-label="Explanation type">
                    <button className={insightTab === "important" ? "active" : ""} onClick={() => setInsightTab("important")} role="tab" aria-selected={insightTab === "important"}>KEY IDEA</button>
                    <button className={insightTab === "exam" ? "active" : ""} onClick={() => setInsightTab("exam")} role="tab" aria-selected={insightTab === "exam"}>APPLY IT</button>
                    <button className={insightTab === "related" ? "active" : ""} onClick={() => setInsightTab("related")} role="tab" aria-selected={insightTab === "related"}>CONNECT</button>
                  </div>
                  <div className="chalk-insight-panel" role="tabpanel" aria-live="polite">
                    <span>{insightTab === "important" ? "THE CORE IDEA" : insightTab === "exam" ? "HOW TO APPLY IT" : "HOW IT CONNECTS"}</span>
                    <p>{insightTab === "important" ? active.explanation : insightTab === "exam" ? active.examTip : active.relatedKnowledge}</p>
                  </div>
                </div>
                <div className="chalkboard-check">
                  <span>30-SECOND CHECK</span>
                  <b>{active.checkQuestion}</b>
                  {isDemo ? (
                    <div className="chalk-answer-list" aria-label="Conditional trace">
                      {["Check from top", "Stop at first true", "Run one branch"].map((answer, index) => (
                        <div key={answer}><i>{index + 1}</i><strong>{answer}</strong><small>✓</small></div>
                      ))}
                    </div>
                  ) : (
                    <p>{showCheckAnswer ? active.checkAnswer : "Think first, then reveal the answer."}</p>
                  )}
                  <button type="button" onClick={startQuiz}>Start knowledge check <b>›</b></button>
                </div>
              </div>
            ) : (
              <div className="chalkboard-ready">
                <span className="chalk-label">READY</span>
                <h2>Show a page to begin the tutor's explanation.</h2>
                <p>Key passages, application tips, connected knowledge, and a quick check will appear here.</p>
              </div>
            )}

          </section>

          <footer className="classroom-footer">
            <div className="scan-status">
              <span className={`status-orb ${analysis ? "ready" : status.includes("Analyz") ? "busy" : ""}`} />
              <span>{status}</span>
              {analysis?.pageSummary && <strong className="page-summary">{analysis.pageSummary}</strong>}
              {(source || isDemo) && <small>{isDemo ? "DEMO" : source === "codex" ? "CODEX AI" : "RETRY GUIDE"}</small>}
            </div>
            <div className="classroom-source-meta">
              <span>{isDemo ? "SAMPLE TEXTBOOK · PYTHON CONDITIONALS" : imageUrl.startsWith("data:") ? "LIVE PAGE FROM PHONE" : "PAIR A PHONE TO SHARE A PAGE"}</span>
            </div>
            <div className="classroom-footer-actions">
              <button type="button" onClick={togglePlayback} disabled={!active}>{isPaused ? "Resume voice" : "Pause voice"}</button>
              <button type="button" onClick={() => setShowConnect(true)}>Connect</button>
            </div>
          </footer>
        </section>
      </main>

      {showConnect && (
        <div className="modal-backdrop" onClick={() => setShowConnect(false)}>
          <div className="connect-modal" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" onClick={() => setShowConnect(false)} aria-label="Close">×</button>
            <span className="modal-kicker">CONNECT YOUR PHONE</span>
            <h2>Join this room from your phone</h2>
            <div className="room-code">{roomId}</div>
            <div className="connect-qr-wrap"><MobileQrCode value={mobileUrl} /></div>
            <p>Open this URL in your phone's browser.</p>
            <code>{mobileUrl}</code>
            <button className="button button-primary" onClick={() => void copyText(mobileUrl)}>Copy URL</button>
            <small>Use a device on the same Wi-Fi network to share the camera feed.</small>
          </div>
        </div>
      )}
    </div>
  );
}

function MobileApp() {
  const roomId = useMemo(getRoomId, []);
  const [videoReady, setVideoReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [status, setStatus] = useState("Connecting…");
  const [sending, setSending] = useState(false);
  const [lessonComplete, setLessonComplete] = useState(false);
  const [selectedImageUrl, setSelectedImageUrl] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const handleMessage = useCallback((message: ServerMessage) => {
    if (message.type === "joined") setStatus(message.peerPresent ? "Connected to the lesson desk" : "Waiting for the lesson desk…");
    if (message.type === "peer") setStatus(message.connected ? "Connected to the lesson desk" : "Lesson desk disconnected. Reconnecting…");
    if (message.type === "analysis-status") {
      setSending(message.status === "processing");
      if (message.status === "error") setStatus(message.message ?? "The analysis could not be completed");
    }
    if (message.type === "analysis") {
      setLessonComplete(true);
      setStatus(message.source === "codex" ? "The English lesson has started on the desktop" : "A recapture guide is shown on the desktop");
    }
  }, []);
  const { connection, peerPresent, send } = useRoom("mobile", roomId, handleMessage);
  const startCamera = async () => {
    setSelectedImageUrl("");
    setVideoReady(false);
    setCameraError("");
    if (!window.isSecureContext && !["localhost", "127.0.0.1", "::1"].includes(window.location.hostname)) {
      setCameraError("This HTTP page cannot request phone camera access. Open the HTTPS phone URL shown on the desktop.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("This browser cannot use the camera. Open the HTTPS URL in the latest Safari or Chrome.");
      return;
    }
    try {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error("Camera video element is not ready");
      video.srcObject = stream;
      await video.play();
      setVideoReady(true);
    } catch {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setCameraError("The camera could not start. Check browser permission and reopen the HTTPS URL.");
    }
  };
  useEffect(() => { void startCamera(); return () => { streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null; }; }, []);
  useEffect(() => {
    if (!videoReady || selectedImageUrl) return;
    const timer = window.setInterval(() => {
      const video = videoRef.current; const canvas = canvasRef.current;
      if (!video || !canvas || video.videoWidth === 0) return;
      canvas.width = Math.min(video.videoWidth, 1280); canvas.height = Math.round(canvas.width * (video.videoHeight / video.videoWidth));
      canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
      send({ type: "frame", roomId, dataUrl: canvas.toDataURL("image/jpeg", 0.72), capturedAt: Date.now() });
    }, 1300);
    return () => window.clearInterval(timer);
  }, [videoReady, selectedImageUrl, roomId, send]);
  const handleMobileImageSelection = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await imageFileToDataUrl(file);
      setSelectedImageUrl(dataUrl);
      setCameraError("");
      setLessonComplete(false);
      setStatus("The selected image was sent to the lesson desk");
      if (!send({ type: "frame", roomId, dataUrl, capturedAt: Date.now() })) {
        setStatus("Waiting for the lesson desk…");
      }
    } catch {
      setCameraError("The image could not be loaded. Choose a JPEG, PNG, or WebP file.");
    }
  };
  const analyze = () => {
    if (selectedImageUrl) {
      setSending(true);
      setLessonComplete(false);
      setStatus("Analyzing the selected image…");
      if (!send({ type: "analyze", roomId, dataUrl: selectedImageUrl })) {
        setSending(false);
        setStatus("Waiting for the lesson desk…");
      }
      return;
    }
    const video = videoRef.current; const canvas = canvasRef.current;
    if (!video || !canvas || video.videoWidth === 0) return;
    canvas.width = Math.min(video.videoWidth, 1280); canvas.height = Math.round(canvas.width * (video.videoHeight / video.videoWidth));
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    setSending(true);
    setLessonComplete(false);
    setStatus("Analyzing the page…");
    if (!send({ type: "analyze", roomId, dataUrl: canvas.toDataURL("image/jpeg", 0.78) })) {
      setSending(false);
      setStatus("Waiting for the lesson desk…");
    }
  };
  return <div className="app-shell mobile-shell"><div className="mobile-brand"><span className="brand-mark">T</span><div><strong>Textbook Teacher</strong><small>phone scanner</small></div><StatusPill tone={connection === "connected" ? "green" : "amber"}>{connection === "connected" ? "Connected" : "Connecting…"}</StatusPill></div><main className="mobile-main"><div className="mobile-intro"><span className="eyebrow">ROOM {roomId}</span><h1>Frame the page.<br /><em>We teach from it.</em></h1><p>{status}</p></div><div className="camera-card"><div className="camera-window">{selectedImageUrl ? <img className="camera-image-preview" src={selectedImageUrl} alt="Selected textbook page" /> : <video ref={videoRef} className={videoReady ? "camera-video" : "camera-video camera-video-hidden"} playsInline muted />}{!videoReady && !selectedImageUrl && <div className="camera-placeholder"><span>SCAN</span><strong>Preparing camera</strong></div>}<div className="camera-corners" /><div className="camera-label">LIVE CAMERA</div><div className="camera-guide-copy">Keep all four page corners visible</div></div><canvas ref={canvasRef} hidden /><div className="camera-actions"><input ref={imageInputRef} type="file" accept="image/*" hidden onChange={handleMobileImageSelection} /><button className="button button-primary button-large" onClick={analyze} disabled={(!videoReady && !selectedImageUrl) || sending}>{sending ? "Analyzing…" : selectedImageUrl ? "Analyze this image" : "Analyze this page"}</button><button className="button button-ghost" onClick={() => imageInputRef.current?.click()}>Choose photo</button><button className="button button-ghost" onClick={() => void startCamera()}>Restart</button></div></div>{cameraError && <div className="mobile-alert"><span>!</span>{cameraError}</div>}<div className="mobile-steps"><div className="mobile-step active"><span>01</span><strong>Frame</strong></div><i /><div className={`mobile-step ${peerPresent ? "active" : ""}`}><span>02</span><strong>Send</strong></div><i /><div className={`mobile-step ${lessonComplete ? "active" : ""}`}><span>03</span><strong>Learn</strong></div></div></main><footer className="mobile-footer">Watch the tutor on the desktop lesson desk</footer></div>;
}

export default function App() { const role = getRole(); return role === "pc" ? <PcApp /> : role === "mobile" ? <MobileApp /> : <Landing />; }
