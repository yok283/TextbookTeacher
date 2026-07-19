import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import PageViewer from "./components/PageViewer";
import Teacher from "./components/Teacher";
import GuideLine from "./components/GuideLine";
import StatusPill from "./components/StatusPill";
import { AnalysisResultSchema, type AnalysisResult, type ServerMessage } from "./types";

const demoAnalysis: AnalysisResult = {
  pageSummary: "光合成は、植物が光のエネルギーを使って養分をつくるはたらきです。",
  learningGoal: "光合成の材料と、できるものを説明できる",
  successCriteria: "光・水・二酸化炭素を使って養分と酸素をつくると自分の言葉で答えられる",
  highlights: [
    { id: "photosynthesis-definition", type: "underline", importance: "high", text: "このはたらきを光合成といいます。", reason: "ページの中心となる定義", explanation: "光合成は、光・水・二酸化炭素から植物が養分をつくるしくみです。", examTip: "「光合成とは何か」を説明する記述問題では、光を使って養分をつくることまで書きます。", relatedKnowledge: "光合成を行う場所は、葉の細胞にある葉緑体です。", commonMistake: "呼吸と混同しないこと。光合成は光を使って養分をつくるはたらきです。", checkQuestion: "光合成とは、どんなはたらき？", checkAnswer: "植物が光を使って養分をつくるはたらきです。", speech: "ここが重要です。このはたらきを光合成といいます。", boundingBox: { x: 0.37, y: 0.42, width: 0.47, height: 0.065 }, sourceBlockId: "line-3" },
    { id: "photosynthesis-inputs", type: "marker", importance: "high", text: "光・水・二酸化炭素が必要", reason: "覚えるべき3つの用語", explanation: "この3つが光合成の材料です。セットで覚えましょう。", examTip: "必要なものを選ぶ問題では、光・水・二酸化炭素の3つを選びます。", relatedKnowledge: "光合成で養分とともに酸素がつくられます。", commonMistake: "酸素は材料ではなく、光合成によってできるものです。", checkQuestion: "光合成に必要なものを3つ言える？", checkAnswer: "光・水・二酸化炭素です。", speech: "次に、必要なものを3つ覚えましょう。光、水、二酸化炭素です。", boundingBox: { x: 0.37, y: 0.52, width: 0.48, height: 0.075 }, sourceBlockId: "callout-1" },
    { id: "growth", type: "callout", importance: "medium", text: "植物の成長に使われます", reason: "理解を深める補足", explanation: "光合成でできた養分は、植物が成長するためのエネルギーになります。", examTip: "光合成でできた養分の使い道を問われたら、成長や生命活動に使うと答えます。", relatedKnowledge: "余った養分は、でんぷんとして植物の体に蓄えられます。", commonMistake: "できた養分をすべてすぐ使うわけではなく、蓄えられる分もあります。", checkQuestion: "光合成でできた養分は何に使われる？", checkAnswer: "植物の成長や生命活動に使われます。", speech: "できた養分は、植物の成長に使われます。", boundingBox: { x: 0.38, y: 0.59, width: 0.4, height: 0.06 }, sourceBlockId: "callout-2" },
  ],
  knowledgeCheck: {
    question: "光合成に必要なものは、どの組み合わせ？",
    options: ["光・水・二酸化炭素", "水・酸素・土", "光・酸素・肥料"],
    answerIndex: 0,
    explanation: "植物は、光のエネルギーを使い、水と二酸化炭素から養分をつくります。",
  },
};

// Do not invent a subject when image analysis is unavailable.
const fallbackAnalysis: AnalysisResult = {
  pageSummary: "この画面の内容を読み取れませんでした。",
  learningGoal: "読み取れる教材画像を準備する",
  successCriteria: "ページの四隅と文字がはっきり見える画像を送信できる",
  highlights: [
    { id: "unreadable-page", type: "callout", importance: "low", text: "画面を読み取れませんでした", reason: "画像解析を完了できなかったため", explanation: "教科書全体が画面に入っているか確認して、もう一度解析してください。", examTip: "文字が読める距離で撮り直してください。", relatedKnowledge: "ページの四隅を画面に入れると位置も正確になります。", commonMistake: "一部分だけを大きく写すと、ページ全体の関係を判断できません。", checkQuestion: "ページの四隅と文字は見えていますか？", checkAnswer: "四隅と文字が見えていれば解析できます。", speech: "画面の内容をまだ読み取れていません。教科書全体が見えるようにして、もう一度解析してください。", boundingBox: null, sourceBlockId: null },
  ],
  knowledgeCheck: null,
};

type Role = "pc" | "mobile";
type Connection = "connecting" | "connected" | "offline";
type InsightTab = "important" | "exam" | "related";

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
  if (!file.type.startsWith("image/")) throw new Error("画像ファイルを選択してください");
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("画像を読み込めませんでした"));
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
  const playedKey = useRef("");
  const stop = useCallback(() => {
    playedKey.current = "";
    window.speechSynthesis?.cancel();
  }, []);
  const speak = useCallback((text: string, key = text) => {
    if (!text || playedKey.current === key) return;
    stop();
    playedKey.current = key;
    if ("speechSynthesis" in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "ja-JP";
      utterance.rate = 0.96;
      window.speechSynthesis.speak(utterance);
    }
  }, [stop]);
  return { speak, stop };
}

function Header({ role, roomId, connection, peerPresent, onHome }: { role: Role; roomId: string; connection: Connection; peerPresent: boolean; onHome?: () => void }) {
  return <header className="topbar"><div className="brand"><span className="brand-mark">✦</span><span>教科書先生</span><small>TEXTBOOK TEACHER</small></div><div className="topbar-center"><span className="room-label">ROOM</span><strong>{roomId}</strong>{onHome && <button className="link-button" onClick={onHome}>役割を変更</button>}</div><div className="topbar-status"><StatusPill tone={connection === "connected" ? "green" : connection === "connecting" ? "amber" : "red"}>{connection === "connected" ? "接続中" : connection === "connecting" ? "接続しています" : "再接続中"}</StatusPill>{role === "pc" && <span className="peer-label">スマホ {peerPresent ? "接続済み" : "待機中"}</span>}</div></header>;
}

function Landing() {
  const roomId = getRoomId();
  return (
    <main className="landing">
      <div className="landing-copy">
        <div className="landing-kicker">LEARNING, MADE ALIVE</div>
        <h1>教科書そのものが<br /><em>先生になる。</em></h1>
        <p>スマホでページを映すだけ。AIが大事な箇所を見つけ、<br />ひかり先生が指さし・音声・クイズで理解まで伴走します。</p>
        <div className="value-pills" aria-label="主な特長">
          <span><b>01</b> 写真を送る</span>
          <span><b>02</b> 重要点を解説</span>
          <span><b>03</b> クイズで定着</span>
        </div>
        <div className="role-cards">
          <a className="role-card role-card-pc" href={`/pc?room=${roomId}`}><span className="role-icon">✦</span><strong>30秒デモを体験</strong><small>PCだけですぐに試せます</small><b>→</b></a>
          <a className="role-card role-card-mobile" href={`/mobile?room=${roomId}`}><span className="role-icon">⌁</span><strong>スマホを接続</strong><small>実際の教科書をカメラで送信</small><b>→</b></a>
        </div>
        <div className="landing-note"><span>●</span> APIキー不要のデモモードを搭載</div>
      </div>
      <div className="landing-preview" aria-label="教科書先生の動作イメージ">
        <div className="preview-top"><span><i /> LIVE LESSON</span><strong>理科・光合成</strong></div>
        <div className="preview-content">
          <div className="preview-page">
            <img src="/sample-textbook.svg" alt="" />
            <span className="preview-highlight preview-highlight-one" />
            <span className="preview-highlight preview-highlight-two" />
          </div>
          <div className="preview-teacher">
            <span>ここが今日の<br /><b>重要ポイント！</b></span>
            <img src="/teacher/hikari-pointing.png" alt="" />
          </div>
        </div>
        <div className="preview-flow"><span className="done">見つける</span><i /><span className="active">わかる</span><i /><span>確かめる</span></div>
      </div>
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
  return dataUrl ? <img className="connect-qr" src={dataUrl} alt="スマホ接続用QRコード" /> : <div className="connect-qr-loading" aria-label="QRコードを生成中">QRコードを生成中…</div>;
}

function PcApp() {
  const roomId = useMemo(getRoomId, []);
  const [imageUrl, setImageUrl] = useState("/sample-textbook.svg");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [source, setSource] = useState<"codex" | "fallback" | null>(null);
  const [status, setStatus] = useState("デモモードで待機中");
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
        ? "画像を解析しています…"
        : message.status === "complete"
          ? (message.message?.includes("complete") ? "解析が完了しました" : message.message ?? "解析が完了しました")
          : message.message ?? "解析中…");
    }
    if (message.type === "analysis") {
      const parsed = AnalysisResultSchema.safeParse(message.result);
      setAnalysis(parsed.success ? parsed.data : fallbackAnalysis);
      setSource(parsed.success ? message.source : "fallback");
      setActiveIndex(0);
      setIsPaused(false);
      setShowQuiz(false);
      setSelectedAnswer(null);
      setStatus(parsed.success && message.source === "codex" ? "解析が完了しました" : parsed.success ? "再撮影ガイドを表示しています" : "解析結果を確認できませんでした");
    }
    if (message.type === "error") setStatus(message.message);
  }, [stopSpeech]);

  const { connection, peerPresent, send } = useRoom("pc", roomId, handleMessage);
  const highlights = analysis?.highlights ?? [];
  const active = highlights[activeIndex];
  const quiz = analysis?.knowledgeCheck;
  const answerIsCorrect = selectedAnswer !== null && selectedAnswer === quiz?.answerIndex;
  const teacherState = status.includes("失敗") || status.includes("できません")
    ? "error"
    : active && (status.includes("完了") || isDemo)
      ? isPaused ? "pointing" : "speaking"
      : status.includes("解析")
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
    const narration = `${active.speech} 重要ポイントは、${active.explanation} テストでは、${active.examTip} よくある間違いは、${active.commonMistake} 一緒に覚えることは、${active.relatedKnowledge}`;
    void speak(narration, `${analysis.pageSummary}:${active.id}`);
    const timer = window.setTimeout(() => {
      if (activeIndex < analysis.highlights.length - 1) {
        setActiveIndex((index) => index + 1);
      } else {
        setIsPaused(true);
        if (isDemo && analysis.knowledgeCheck) setShowQuiz(true);
      }
    }, isDemo ? 8_000 : Math.min(18_000, Math.max(9_000, 3_500 + narration.length * 65)));
    return () => {
      window.clearTimeout(timer);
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
    setImageUrl("/sample-textbook.svg");
    setAnalysis(demoAnalysis);
    setSource(null);
    setStatus("デモレッスンを再生中");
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
      setStatus("解析サーバーに接続できません。接続を確認してもう一度お試しください。");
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
      setStatus("画像を解析しています…");
      setShowQuiz(false);
      setSelectedAnswer(null);
      const sent = send({ type: "analyze", roomId, dataUrl });
      if (!sent) void applyDirectAnalysis(dataUrl);
    } catch {
      setStatus("画像を読み込めませんでした。JPEG・PNG・WebPを選択してください。");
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
      ? `正解です。${quiz.explanation}`
      : `惜しいです。正解は「${quiz.options[quiz.answerIndex]}」です。${quiz.explanation}`;
    void speak(feedback, `${analysis?.pageSummary}:quiz:${index}`);
  };

  const shareMobileLink = async () => { await copyText(mobileUrl); setShowConnect(true); };
  return (
    <div className="app-shell pc-shell">
      <Header role="pc" roomId={roomId} connection={connection} peerPresent={peerPresent} onHome={() => { window.location.href = "/"; }} />
      <main className="pc-main">
        <section className="control-strip">
          <div>
            <div className="eyebrow">LIVE TEACHING DESK <span className="live-dot" /></div>
            <h1>見つけて、わかって、<em>自分で答えられる。</em></h1>
          </div>
          <div className="toolbar">
            <span className={`subscription-badge ${llmReady === true ? "ready" : llmReady === false ? "error" : ""}`}>
              <i />{llmReady === true ? `${llmModel} + ChatGPT` : llmReady === false ? "ChatGPT認証が必要" : "認証を確認中"}
            </span>
            <input ref={uploadInputRef} type="file" accept="image/*" hidden onChange={handlePcImageUpload} />
            <button className="button button-secondary" onClick={() => uploadInputRef.current?.click()}>画像をアップロード</button>
            <button className="button button-secondary" onClick={shareMobileLink}>スマホを接続</button>
            <button className="button button-primary" onClick={runDemo}>✦ 30秒デモ</button>
          </div>
        </section>

        <section className="workspace">
          <GuideLine targetId={active?.id} active={!showQuiz && Boolean(active) && (teacherState === "pointing" || teacherState === "speaking")} />
          <div className="lesson-panel">
            <div className="panel-heading">
              <div><span className="panel-kicker">PAGE SCANNER</span><h2>教科書の重要ポイント</h2></div>
              <StatusPill tone={isDemo ? "amber" : peerPresent ? "green" : "gray"}>{isDemo ? "審査用デモ" : peerPresent ? "スマホ映像" : "スマホ待機中"}</StatusPill>
            </div>
            <div className="viewer-wrap">
              <PageViewer imageUrl={imageUrl} highlights={highlights} activeId={showQuiz ? undefined : active?.id} />
              <div className="viewer-caption">
                <span>{isDemo ? "サンプル教材 — 理科・光合成" : imageUrl.startsWith("data:") ? "スマートフォンから受信中" : "スマホを接続するとここに表示"}</span>
                <span>{analysis ? `${highlights.length} 箇所を発見` : "解析待ち"}</span>
              </div>
            </div>
            <div className="scan-status">
              <span className={`status-orb ${analysis ? "ready" : status.includes("解析") ? "busy" : ""}`} />
              <span>{status}</span>
              {analysis?.pageSummary && <strong className="page-summary">{analysis.pageSummary}</strong>}
              {(source || isDemo) && <small>{isDemo ? "DEMO" : source === "codex" ? "CODEX AI" : "RETRY GUIDE"}</small>}
            </div>
          </div>

          <aside className="teacher-panel">
            <div className="teacher-panel-top">
              <div><span className="panel-kicker">YOUR TEACHER</span><h2>ひかり先生</h2></div>
              <span className="teacher-mood">{showQuiz ? "理解度チェック" : active ? "解説中" : "待機中"}</span>
            </div>

            {analysis && (
              <div className="lesson-goal" title={`できたらOK：${analysis.successCriteria}`}>
                <b>今日のゴール</b>
                <span>{analysis.learningGoal}</span>
                <small>できたらOK：{analysis.successCriteria}</small>
              </div>
            )}

            <div className="learning-track" aria-label="学習の流れ">
              <span className={analysis ? "done" : "active"}><b>1</b> 見つける</span>
              <i />
              <span className={analysis && !showQuiz ? "active" : analysis ? "done" : ""}><b>2</b> わかる</span>
              <i />
              <span className={showQuiz ? "active" : ""}><b>3</b> 確かめる</span>
            </div>

            {showQuiz && quiz ? (
              <div className="quiz-card">
                <div className="quiz-kicker">QUICK CHECK</div>
                <h3>{quiz.question}</h3>
                <div className="quiz-options">
                  {quiz.options.map((option, index) => {
                    const isCorrect = selectedAnswer !== null && index === quiz.answerIndex;
                    const isWrong = selectedAnswer === index && index !== quiz.answerIndex;
                    return (
                      <button
                        key={option}
                        className={`quiz-option ${isCorrect ? "correct" : ""} ${isWrong ? "wrong" : ""}`}
                        onClick={() => selectAnswer(index)}
                        disabled={selectedAnswer !== null}
                      >
                        <span>{String.fromCharCode(65 + index)}</span>{option}
                      </button>
                    );
                  })}
                </div>
                {selectedAnswer !== null && (
                  <div className={`quiz-feedback ${answerIsCorrect ? "correct" : "wrong"}`}>
                    <strong>{answerIsCorrect ? "正解！しっかり理解できています。" : "惜しい！もう一度ポイントを確認しよう。"}</strong>
                    <p>{quiz.explanation}</p>
                  </div>
                )}
                <button className="quiz-review" onClick={() => { setShowQuiz(false); setSelectedAnswer(null); moveToHighlight(0); }}>← 解説を見直す</button>
              </div>
            ) : (
              <>
                <div className="teacher-stage">
                  <Teacher state={teacherState} />
                  <div className="speech-bubble" aria-live="polite">
                    {active ? (
                      <>
                        <span className="bubble-tag">POINT {activeIndex + 1} / {highlights.length} · {active.reason}</span>
                        <strong>{active.speech}</strong>
                        <div className="insight-tabs" role="tablist" aria-label="解説の種類">
                          <button className={insightTab === "important" ? "active" : ""} onClick={() => setInsightTab("important")} role="tab" aria-selected={insightTab === "important"}>重要</button>
                          <button className={insightTab === "exam" ? "active" : ""} onClick={() => setInsightTab("exam")} role="tab" aria-selected={insightTab === "exam"}>テスト</button>
                          <button className={insightTab === "related" ? "active" : ""} onClick={() => setInsightTab("related")} role="tab" aria-selected={insightTab === "related"}>一緒に理解</button>
                        </div>
                        <div className={`insight-panel insight-${insightTab}`} role="tabpanel">
                          <p>{insightTab === "important" ? active.explanation : insightTab === "exam" ? active.examTip : active.relatedKnowledge}</p>
                          {insightTab === "exam" && <small><b>つまずき注意</b>{active.commonMistake}</small>}
                        </div>
                        <button
                          className={`micro-check ${showCheckAnswer ? "revealed" : ""}`}
                          onClick={() => {
                            const next = !showCheckAnswer;
                            setShowCheckAnswer(next);
                            if (next) void speak(`答えは、${active.checkAnswer}`, `${analysis?.pageSummary}:${active.id}:check`);
                          }}
                          aria-expanded={showCheckAnswer}
                        >
                          <span>30秒チェック</span>
                          <b>{active.checkQuestion}</b>
                          <em>{showCheckAnswer ? active.checkAnswer : "考えてから答えを見る"}</em>
                        </button>
                      </>
                    ) : (
                      <><span className="bubble-tag">準備OK</span><strong>ページを映すと、<br />大事なところを探します。</strong></>
                    )}
                  </div>
                </div>
                <div className="lesson-controls">
                  <div className="lesson-dots" aria-label="解説ポイント">
                    {highlights.map((highlight, index) => (
                      <button key={highlight.id} className={index === activeIndex ? "active" : ""} onClick={() => moveToHighlight(index)} aria-label={`ポイント${index + 1}`} />
                    ))}
                  </div>
                  <div className="playback-buttons">
                    <button onClick={() => moveToHighlight(activeIndex - 1)} disabled={!active || activeIndex === 0} aria-label="前のポイント">‹</button>
                    <button onClick={togglePlayback} disabled={!active} aria-label={isPaused ? "再生" : "一時停止"}>{isPaused ? "▶" : "Ⅱ"}</button>
                    <button onClick={() => moveToHighlight(activeIndex + 1)} disabled={!active || activeIndex === highlights.length - 1} aria-label="次のポイント">›</button>
                  </div>
                  <button className="quiz-start" onClick={startQuiz} disabled={!quiz}>理解度チェック →</button>
                </div>
                <div className="keyboard-hint">← → ポイント切替　Space 再生・停止</div>
              </>
            )}
          </aside>
        </section>
      </main>

      {showConnect && (
        <div className="modal-backdrop" onClick={() => setShowConnect(false)}>
          <div className="connect-modal" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" onClick={() => setShowConnect(false)} aria-label="閉じる">×</button>
            <span className="modal-kicker">CONNECT YOUR PHONE</span>
            <h2>スマホを同じルームに接続</h2>
            <div className="room-code">{roomId}</div>
            <div className="connect-qr-wrap"><MobileQrCode value={mobileUrl} /></div>
            <p>スマホのブラウザで、次のURLを開いてください。</p>
            <code>{mobileUrl}</code>
            <button className="button button-primary" onClick={() => void copyText(mobileUrl)}>URLをコピー</button>
            <small>同じWi-Fiに接続した端末で開くと、カメラ映像を受信できます。</small>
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
  const [status, setStatus] = useState("接続しています…");
  const [sending, setSending] = useState(false);
  const [lessonComplete, setLessonComplete] = useState(false);
  const [selectedImageUrl, setSelectedImageUrl] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const handleMessage = useCallback((message: ServerMessage) => {
    if (message.type === "joined") setStatus(message.peerPresent ? "PCに接続しました" : "PCの接続を待っています…");
    if (message.type === "peer") setStatus(message.connected ? "PCに接続しました" : "PCが切断されました。再接続中…");
    if (message.type === "analysis-status") {
      setSending(message.status === "processing");
      if (message.status === "error") setStatus(message.message ?? "解析を完了できませんでした");
    }
    if (message.type === "analysis") {
      setLessonComplete(true);
      setStatus(message.source === "codex" ? "PCで先生の解説が始まりました" : "PCに再撮影ガイドを表示しました");
    }
  }, []);
  const { connection, peerPresent, send } = useRoom("mobile", roomId, handleMessage);
  const startCamera = async () => {
    setSelectedImageUrl("");
    setVideoReady(false);
    setCameraError("");
    if (!window.isSecureContext && !["localhost", "127.0.0.1", "::1"].includes(window.location.hostname)) {
      setCameraError("このURLはHTTPのため、スマホのブラウザがカメラを許可できません。PC画面に表示されたHTTPSのスマホ用URLを開いてください。");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("このブラウザではカメラを利用できません。最新版のSafariまたはChromeでHTTPSのURLを開いてください。");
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
      setCameraError("カメラを起動できませんでした。ブラウザのカメラ許可を確認し、HTTPSのURLで再度お試しください。");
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
      setStatus("選択した画像をPCへ送信しました");
      if (!send({ type: "frame", roomId, dataUrl, capturedAt: Date.now() })) {
        setStatus("PCとの接続を待っています…");
      }
    } catch {
      setCameraError("画像を読み込めませんでした。JPEG・PNG・WebPを選択してください。");
    }
  };
  const analyze = () => {
    if (selectedImageUrl) {
      setSending(true);
      setLessonComplete(false);
      setStatus("選択した画像を解析しています…");
      if (!send({ type: "analyze", roomId, dataUrl: selectedImageUrl })) {
        setSending(false);
        setStatus("PCとの接続を待っています…");
      }
      return;
    }
    const video = videoRef.current; const canvas = canvasRef.current;
    if (!video || !canvas || video.videoWidth === 0) return;
    canvas.width = Math.min(video.videoWidth, 1280); canvas.height = Math.round(canvas.width * (video.videoHeight / video.videoWidth));
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    setSending(true);
    setLessonComplete(false);
    setStatus("ページを解析しています…");
    if (!send({ type: "analyze", roomId, dataUrl: canvas.toDataURL("image/jpeg", 0.78) })) {
      setSending(false);
      setStatus("PCとの接続を待っています…");
    }
  };
  return <div className="app-shell mobile-shell"><div className="mobile-brand"><span className="brand-mark">✦</span><div><strong>教科書先生</strong><small>スマホカメラ</small></div><StatusPill tone={connection === "connected" ? "green" : "amber"}>{connection === "connected" ? "接続中" : "接続中…"}</StatusPill></div><main className="mobile-main"><div className="mobile-intro"><span className="eyebrow">ROOM {roomId}</span><h1>教科書を<br /><em>映してください。</em></h1><p>{status}</p></div><div className="camera-card"><div className="camera-window">{selectedImageUrl ? <img className="camera-image-preview" src={selectedImageUrl} alt="選択した教科書画像" /> : <video ref={videoRef} className={videoReady ? "camera-video" : "camera-video camera-video-hidden"} playsInline muted />}{!videoReady && !selectedImageUrl && <div className="camera-placeholder"><span>⌁</span><strong>カメラを準備中</strong></div>}<div className="camera-corners" /><div className="camera-label">LIVE CAMERA</div></div><canvas ref={canvasRef} hidden /><div className="camera-actions"><input ref={imageInputRef} type="file" accept="image/*" hidden onChange={handleMobileImageSelection} /><button className="button button-primary button-large" onClick={analyze} disabled={(!videoReady && !selectedImageUrl) || sending}>{sending ? "解析中…" : selectedImageUrl ? "この画像を解析する  →" : "このページを解析する  →"}</button><button className="button button-ghost" onClick={() => imageInputRef.current?.click()}>写真を選ぶ</button><button className="button button-ghost" onClick={() => void startCamera()}>カメラを再起動</button></div></div>{cameraError && <div className="mobile-alert"><span>!</span>{cameraError}</div>}<div className="mobile-steps"><div className="mobile-step active"><span>01</span><strong>映す</strong></div><i /><div className={`mobile-step ${peerPresent ? "active" : ""}`}><span>02</span><strong>送る</strong></div><i /><div className={`mobile-step ${lessonComplete ? "active" : ""}`}><span>03</span><strong>学ぶ</strong></div></div></main><footer className="mobile-footer">PC画面で先生の解説を見てください <span>✦</span></footer></div>;
}

export default function App() { const role = getRole(); return role === "pc" ? <PcApp /> : role === "mobile" ? <MobileApp /> : <Landing />; }
