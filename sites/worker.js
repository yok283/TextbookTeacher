const rooms = new Map();

const fallback = {
  en: {
    pageSummary: "Live image analysis is available in the local desktop app. The hosted demo is ready to explore with the sample lesson.",
    learningGoal: "Explore the sample lesson, then use the desktop app for a new textbook page",
    successCriteria: "Open the 30-second demo and complete its guided knowledge check",
    highlights: [{
      id: "hosted-demo",
      type: "callout",
      importance: "low",
      text: "Hosted demo",
      reason: "The hosted edition does not have access to the local Codex session",
      explanation: "Return to the landing page and start the sample lesson to explore the complete teaching flow.",
      examTip: "Use the desktop edition when you want to analyze a new textbook photo.",
      relatedKnowledge: "The sample lesson includes highlights, explanations, speech, and a knowledge check.",
      commonMistake: "Uploading a new photo here cannot use the Codex session running on your computer.",
      checkQuestion: "Where can a new textbook photo be analyzed?",
      checkAnswer: "In the local desktop edition.",
      speech: "This hosted edition is ready for the sample lesson. Use the desktop edition to analyze a new textbook photo.",
      boundingBox: null,
      sourceBlockId: null,
    }],
    knowledgeCheck: null,
    understandingMap: [{ concept: "Hosted sample lesson", status: "review", evidence: "Start the 30-second demo from the landing page" }],
  },
  ja: {
    pageSummary: "画像のリアルタイム解析はローカルのデスクトップ版で利用できます。公開版ではサンプル授業をすぐに体験できます。",
    learningGoal: "サンプル授業を体験し、新しい教科書ページはデスクトップ版で解析する",
    successCriteria: "30秒デモを開き、確認問題まで進める",
    highlights: [{
      id: "hosted-demo",
      type: "callout",
      importance: "low",
      text: "公開デモ",
      reason: "公開版から端末内の Codex セッションにはアクセスできません",
      explanation: "トップページに戻って30秒デモを開始すると、授業の流れを一通り体験できます。",
      examTip: "新しい教科書写真を解析するときはデスクトップ版を使ってください。",
      relatedKnowledge: "サンプル授業には、ハイライト、解説、読み上げ、確認問題が含まれています。",
      commonMistake: "公開版に写真をアップロードしても、手元のパソコンで動く Codex セッションは利用できません。",
      checkQuestion: "新しい教科書写真はどこで解析できますか？",
      checkAnswer: "ローカルのデスクトップ版です。",
      speech: "公開版ではサンプル授業を体験できます。新しい教科書写真の解析にはデスクトップ版を使ってください。",
      boundingBox: null,
      sourceBlockId: null,
    }],
    knowledgeCheck: null,
    understandingMap: [{ concept: "公開サンプル授業", status: "review", evidence: "トップページから30秒デモを開始してください" }],
  },
};

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function send(socket, payload) {
  try { socket.send(JSON.stringify(payload)); } catch { /* disconnected */ }
}

function broadcast(roomId, payload, except) {
  for (const peer of rooms.get(roomId) ?? []) {
    if (peer.socket !== except) send(peer.socket, payload);
  }
}

function handleWebSocket(request) {
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return new Response("Expected a WebSocket upgrade", { status: 426 });
  }

  const pair = new WebSocketPair();
  const client = pair[0];
  const server = pair[1];
  server.accept();
  let peer;

  server.addEventListener("message", (event) => {
    try {
      const message = JSON.parse(String(event.data));
      if (message.type === "join") {
        const roomId = String(message.roomId ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
        const role = message.role === "mobile" ? "mobile" : "pc";
        if (!roomId) return send(server, { type: "error", message: "Room ID is required" });
        peer = { socket: server, roomId, role, language: "ja" };
        if (!rooms.has(roomId)) rooms.set(roomId, new Set());
        rooms.get(roomId).add(peer);
        send(server, { type: "joined", roomId, role, peerPresent: [...rooms.get(roomId)].some((item) => item.role !== role) });
        broadcast(roomId, { type: "peer", role, connected: true }, server);
      } else if (peer && message.type === "language" && (message.language === "en" || message.language === "ja")) {
        peer.language = message.language;
      } else if (peer && message.type === "frame" && typeof message.dataUrl === "string") {
        broadcast(peer.roomId, { type: "frame", dataUrl: message.dataUrl, capturedAt: Number(message.capturedAt ?? Date.now()) }, server);
      } else if (peer && message.type === "analyze") {
        const language = message.language === "en" ? "en" : peer.language === "en" ? "en" : "ja";
        broadcast(peer.roomId, { type: "analysis-status", status: "processing", message: language === "ja" ? "公開デモを準備しています…" : "Preparing the hosted demo…", language });
        broadcast(peer.roomId, { type: "analysis", result: fallback[language], source: "fallback", fallbackReason: "cli-unavailable", language });
        broadcast(peer.roomId, { type: "analysis-status", status: "complete", message: language === "ja" ? "新しい画像の解析にはデスクトップ版を使ってください。" : "Use the desktop edition to analyze a new image.", language });
      }
    } catch {
      send(server, { type: "error", message: "Unable to process message" });
    }
  });

  server.addEventListener("close", () => {
    if (!peer) return;
    const room = rooms.get(peer.roomId);
    room?.delete(peer);
    broadcast(peer.roomId, { type: "peer", role: peer.role, connected: false });
    if (!room?.size) rooms.delete(peer.roomId);
  });

  return new Response(null, { status: 101, webSocket: client });
}

async function assetResponse(request, env) {
  let response = await env.ASSETS.fetch(request);
  if (response.status === 404 && request.method === "GET") {
    response = await env.ASSETS.fetch(new Request(new URL("/index.html", request.url), request));
  }
  const headers = new Headers(response.headers);
  headers.set("x-content-type-options", "nosniff");
  headers.set("x-frame-options", "DENY");
  headers.set("referrer-policy", "no-referrer");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/ws") return handleWebSocket(request);
    if (url.pathname === "/api/health") {
      return json({ ok: true, hosted: true, llm: { engine: "desktop-only", ready: false }, speech: "browser" });
    }
    if (url.pathname === "/api/network-info") return json({ addresses: [], serverPort: 443, securePort: 443 });
    if (url.pathname === "/api/analyze" && request.method === "POST") {
      let language = "ja";
      try { language = (await request.json()).language === "en" ? "en" : "ja"; } catch { /* default Japanese */ }
      return json({ result: fallback[language], source: "fallback", fallbackReason: "cli-unavailable" });
    }
    return assetResponse(request, env);
  },
};
