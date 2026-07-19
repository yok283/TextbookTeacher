import "dotenv/config";
import express from "express";
import { createServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { getCertificate } from "@vitejs/plugin-basic-ssl";
import { WebSocketServer, WebSocket } from "ws";
import { z } from "zod";
import { existsSync, readFileSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { homedir, networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";

const PORT = Number(process.env.PORT ?? 8787);
const SECURE_PORT = Number(process.env.SECURE_PORT ?? PORT + 1);
const CODEX_MODEL = process.env.CODEX_MODEL?.trim() || "gpt-5.6-sol";
const MAX_IMAGE_DATA_URL_LENGTH = 7_500_000;
const app = express();
app.use(express.json({ limit: "8mb" }));
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
});

const BoundingBoxSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  width: z.number().min(0).max(1),
  height: z.number().min(0).max(1),
}).superRefine((box, context) => {
  if (box.x + box.width > 1.00001) {
    context.addIssue({ code: "custom", path: ["width"], message: "bounding box exceeds image width" });
  }
  if (box.y + box.height > 1.00001) {
    context.addIssue({ code: "custom", path: ["height"], message: "bounding box exceeds image height" });
  }
});
const HighlightSchema = z.object({
  id: z.string(),
  type: z.enum(["underline", "marker", "callout"]),
  importance: z.enum(["high", "medium", "low"]),
  text: z.string(),
  reason: z.string(),
  explanation: z.string(),
  examTip: z.string(),
  relatedKnowledge: z.string(),
  commonMistake: z.string(),
  checkQuestion: z.string(),
  checkAnswer: z.string(),
  speech: z.string(),
  boundingBox: BoundingBoxSchema.nullable().optional(),
  sourceBlockId: z.string().nullable().optional(),
});
const KnowledgeCheckSchema = z.object({
  question: z.string(),
  options: z.array(z.string()).length(3),
  answerIndex: z.number().int().min(0).max(2),
  explanation: z.string(),
});
const AnalysisResultSchema = z.object({
  pageSummary: z.string(),
  learningGoal: z.string(),
  successCriteria: z.string(),
  highlights: z.array(HighlightSchema).min(1).max(3),
  knowledgeCheck: KnowledgeCheckSchema.nullable().optional(),
});
type AnalysisResult = z.infer<typeof AnalysisResultSchema>;

// Never claim a subject that is not visible in the submitted image.
const fallbackResult: AnalysisResult = {
  pageSummary: "この画面の内容を読み取れませんでした。",
  learningGoal: "教科書の文字が読める画像を準備する",
  successCriteria: "ページ全体と文字がはっきり見える画像を送信できる",
  highlights: [
    {
      id: "unreadable-page",
      type: "callout",
      importance: "low",
      text: "画面を読み取れませんでした",
      reason: "画像解析を完了できなかったため",
      explanation: "教科書全体が画面に入っているか確認して、もう一度解析してください。",
      examTip: "画像を撮り直してから、教科書に書かれた重要語句を確認しましょう。",
      relatedKnowledge: "ページ全体と文字がはっきり写ると、より正確に解説できます。",
      commonMistake: "ページの一部だけを大きく写すと、文脈や位置を正しく判断できません。",
      checkQuestion: "ページの四隅と文字は、はっきり写っていますか？",
      checkAnswer: "四隅が入り、文字を読める明るさと距離なら準備完了です。",
      speech: "画面の内容をまだ読み取れていません。教科書全体が見えるようにして、もう一度解析してください。",
      boundingBox: null,
      sourceBlockId: null,
    },
  ],
  knowledgeCheck: null,
};

function send(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
}

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/\x60\x60\x60(?:json)?\s*([\s\S]*?)\x60\x60\x60/i)?.[1];
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    const candidate = fenced ?? (start >= 0 && end > start ? trimmed.slice(start, end + 1) : "");
    if (!candidate) throw new Error("Codex returned no JSON object");
    return JSON.parse(candidate);
  }
}

type AnalysisFallbackReason =
  | "busy"
  | "invalid-image"
  | "cli-unavailable"
  | "auth-required"
  | "model-unavailable"
  | "timeout"
  | "process-failed"
  | "invalid-output";

type AnalysisRun = {
  result: AnalysisResult;
  source: "codex" | "fallback";
  fallbackReason?: AnalysisFallbackReason;
};

class CodexAnalysisError extends Error {
  constructor(public readonly reason: Exclude<AnalysisFallbackReason, "busy">) {
    super(reason);
  }
}

const ANALYSIS_TIMEOUT_MS = 90_000;
const CODEX_DISABLED_FEATURES = [
  "plugins",
  "apps",
  "browser_use",
  "computer_use",
  "image_generation",
  "multi_agent",
  "hooks",
  "shell_snapshot",
] as const;
const ANALYSIS_PROMPT = [
  "Analyze the attached textbook page as a Japanese tutor.",
  "Return only JSON matching the provided schema; do not include markdown or commentary.",
  "Use Japanese for every user-facing string.",
  "Set learningGoal to one observable lesson objective and successCriteria to one concrete action the learner should be able to perform after the lesson.",
  "Select exactly three educationally distinct visible points when the page contains enough material.",
  "Base every statement on the submitted image only; never assume the page is about a particular subject when it is not visible.",
  "For each highlight, explain why it matters, give a short child-friendly explanation and speech text, an examTip describing a likely test question and the exact rule needed to answer it, relatedKnowledge describing a contrast, response pattern, or concept that should be learned together, commonMistake describing one plausible misconception, and a checkQuestion/checkAnswer pair for 30-second active recall.",
  "Make every checkQuestion answerable from the visible page plus that highlight's explanation. Keep checkAnswer concise and diagnostic.",
  "CommonMistake must contrast the wrong idea with the correct rule instead of merely warning the learner to be careful.",
  "The speech must explicitly name the highlighted visible text and teach its rule or function. Never provide only a translation or a vague statement that it is important.",
  "Across the three highlights, cover the page's central rule, a likely test distinction, and a related expression or answer pattern. Do not spend separate highlights merely translating a source noun phrase and its replacement when both can be taught as one rule.",
  "Bounding boxes use the entire submitted image as the coordinate space, including all page margins: x=left/imageWidth, y=top/imageHeight, width=boxWidth/imageWidth, height=boxHeight/imageHeight.",
  "Every boundingBox must tightly enclose only the exact words in highlight.text. Do not include nearby arrows, illustrations, speech balloons, labels, answer areas, or the whole exercise region.",
  "For language textbook pages, choose the shortest visible token or response chunk that carries the rule, such as a target pronoun, auxiliary, or short answer. Teach the full sentence pattern in the explanation fields instead of drawing a box around a long sentence.",
  "If a long example sentence is educational but a shorter visible chunk expresses the tested rule, set highlight.text and boundingBox to that shorter chunk.",
  "For a single underlined text line, boundingBox height should normally be no more than 0.04 and its width must stop at the final selected word.",
  "When the same word appears more than once, the boundingBox must point to the exact occurrence discussed in that highlight's explanation, not another copy of the word.",
  "If a worked example uses colored printed boxes and arrows to show a replacement, prioritize the words inside those printed boxes and use the visible printed box edges to verify the boundingBox; exclude the connecting arrow.",
  "When a noun phrase is visibly replaced by a pronoun, prefer highlighting the replacement pronoun and explain the complete mapping in explanation, examTip, and relatedKnowledge. Do not select the source noun phrase as a standalone point unless it teaches a different rule.",
  "Before returning JSON, re-check every boundingBox against the full image dimensions and reject or correct any box that falls in a blank margin or does not visibly contain highlight.text.",
  "If you cannot verify an exact text location, return boundingBox null. A missing box is preferable to an approximate or misleading box.",
  "Create one grounded three-choice knowledgeCheck that verifies the page's central idea. Set answerIndex to the zero-based correct option and explain the answer briefly.",
  "Use type underline, marker, or callout and importance high, medium, or low.",
].join(" ");

function codexCommand(): string {
  return process.env.CODEX_BIN?.trim() || (process.platform === "win32" ? "codex.cmd" : "codex");
}

function findOnPath(fileName: string): string | null {
  for (const directory of (process.env.PATH ?? "").split(process.platform === "win32" ? ";" : ":")) {
    if (!directory) continue;
    const candidate = join(directory, fileName);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

type CodexLaunch = {
  command: string;
  prefixArgs: string[];
  display: string;
};

type CodexAuthMode = "chatgpt" | "api-key" | "unknown";

function codexAuthMode(): CodexAuthMode {
  try {
    const authPath = join(homedir(), ".codex", "auth.json");
    if (!existsSync(authPath)) return "unknown";
    const auth = JSON.parse(readFileSync(authPath, "utf8")) as { auth_mode?: string; OPENAI_API_KEY?: string | null };
    if (auth.auth_mode === "chatgpt") return "chatgpt";
    if (auth.auth_mode === "apikey" || auth.auth_mode === "api-key" || auth.OPENAI_API_KEY) return "api-key";
    return "unknown";
  } catch {
    return "unknown";
  }
}

function codexLaunch(): CodexLaunch {
  const configured = process.env.CODEX_BIN?.trim();
  const localBin = join(
    process.cwd(),
    "node_modules",
    ".bin",
    process.platform === "win32" ? "codex.cmd" : "codex",
  );
  const resolvedPath = configured
    ? (existsSync(configured) ? configured : findOnPath(configured))
    : (existsSync(localBin) ? localBin : findOnPath(process.platform === "win32" ? "codex.cmd" : "codex"));
  const siblingScript = resolvedPath?.replace(/\.cmd$/i, ".ps1");
  const scriptPath = process.platform === "win32"
    ? resolvedPath?.toLowerCase().endsWith(".ps1")
      ? resolvedPath
      : siblingScript && existsSync(siblingScript)
        ? siblingScript
        : resolvedPath
          ? null
          : findOnPath("codex.ps1")
    : null;

  if (scriptPath) {
    return {
      command: "powershell.exe",
      prefixArgs: ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", scriptPath],
      display: scriptPath,
    };
  }

  return {
    command: resolvedPath || configured || codexCommand(),
    prefixArgs: [],
    display: resolvedPath || configured || codexCommand(),
  };
}

function imageDataUrl(dataUrl: string): { buffer: Buffer; extension: string } | null {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/i);
  if (!match) return null;

  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length || buffer.length > 6_000_000) return null;

  const mime = match[1].toLowerCase();
  return {
    buffer,
    extension: mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg",
  };
}

function detectColoredBoxes(imagePath: string): Promise<string> {
  const scriptPath = join(process.cwd(), "tools", "detect_colored_boxes.py");
  if (!existsSync(scriptPath)) return Promise.resolve("");

  return new Promise((resolve) => {
    let output = "";
    let settled = false;
    const child = spawn(process.env.PYTHON_BIN?.trim() || "python", [scriptPath, imagePath], {
      cwd: process.cwd(),
      shell: false,
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    });
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      resolve("");
    }, 4_000);
    child.stdout?.on("data", (chunk: Buffer | string) => {
      output += chunk.toString();
      if (output.length > 10_000) output = output.slice(0, 10_000);
    });
    child.on("error", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve("");
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve(code === 0 && output.trim() !== "[]" ? output.trim() : "");
    });
  });
}

function runCodexProcess(imagePath: string, outputPath: string, coloredBoxes: string): Promise<void> {
  const schemaPath = join(process.cwd(), "analysis-result.schema.json");
  const launch = codexLaunch();
  if (!existsSync(schemaPath)) return Promise.reject(new CodexAnalysisError("process-failed"));
  if (codexAuthMode() !== "chatgpt") return Promise.reject(new CodexAnalysisError("auth-required"));

  return new Promise((resolve, reject) => {
    let settled = false;
    let stderr = "";
    const childEnv = { ...process.env };
    delete childEnv.OPENAI_API_KEY;
    delete childEnv.CODEX_API_KEY;

    const groundingPrompt = coloredBoxes
      ? `${ANALYSIS_PROMPT} A local color detector found these possible cyan/blue printed rectangles in full-image normalized coordinates: ${coloredBoxes}. Visually identify which candidate actually contains each selected word. When a selected word is inside a candidate, copy that candidate's coordinates exactly as its boundingBox. Ignore candidates that are labels, decorations, or do not contain the selected text.`
      : ANALYSIS_PROMPT;
    const child = spawn(launch.command, [
      ...launch.prefixArgs,
      "exec",
      "--ignore-user-config",
      "--ignore-rules",
      "--ephemeral",
      "--sandbox",
      "read-only",
      "--model",
      CODEX_MODEL,
      "--image",
      imagePath,
      "--output-schema",
      schemaPath,
      "--output-last-message",
      outputPath,
      "--cd",
      process.cwd(),
      ...CODEX_DISABLED_FEATURES.flatMap((feature) => ["--disable", feature]),
      groundingPrompt,
    ], {
      cwd: process.cwd(),
      env: childEnv,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new CodexAnalysisError("timeout"));
    }, ANALYSIS_TIMEOUT_MS);

    child.stderr?.on("data", (chunk: Buffer | string) => {
      stderr += chunk.toString();
      if (stderr.length > 2_000) stderr = stderr.slice(-2_000);
    });

    child.on("error", (error: NodeJS.ErrnoException) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      reject(new CodexAnalysisError(error.code === "ENOENT" ? "cli-unavailable" : "process-failed"));
    });

    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);

      if (code !== 0) {
        const authFailure = /login|auth|credential|unauthorized|api key/i.test(stderr);
        const modelFailure = /requires a newer version|model.+(?:not found|unavailable|unsupported)|unknown model/i.test(stderr);
        reject(new CodexAnalysisError(authFailure ? "auth-required" : modelFailure ? "model-unavailable" : "process-failed"));
        return;
      }

      resolve();
    });
  });
}

let analysisBusy = false;

async function analyzeWithCodex(dataUrl: string): Promise<AnalysisResult> {
  const image = imageDataUrl(dataUrl);
  if (!image) throw new CodexAnalysisError("invalid-image");

  const imagePath = join(tmpdir(), "textbook-teacher-" + randomUUID() + "." + image.extension);
  const outputPath = join(tmpdir(), "textbook-teacher-" + randomUUID() + ".json");

  try {
    await writeFile(imagePath, image.buffer);
    const coloredBoxes = await detectColoredBoxes(imagePath);
    await runCodexProcess(imagePath, outputPath, coloredBoxes);

    const output = await readFile(outputPath, "utf8");
    const parsed = AnalysisResultSchema.safeParse(extractJson(output));
    if (!parsed.success) throw new CodexAnalysisError("invalid-output");

    return parsed.data;
  } finally {
    await Promise.allSettled([
      rm(imagePath, { force: true }),
      rm(outputPath, { force: true }),
    ]);
  }
}

async function runAnalysis(dataUrl: string): Promise<AnalysisRun> {
  if (analysisBusy) {
    return { result: fallbackResult, source: "fallback", fallbackReason: "busy" };
  }

  analysisBusy = true;
  try {
    return { result: await analyzeWithCodex(dataUrl), source: "codex" };
  } catch (error) {
    const reason = error instanceof CodexAnalysisError ? error.reason : "process-failed";
    return { result: fallbackResult, source: "fallback", fallbackReason: reason };
  } finally {
    analysisBusy = false;
  }
}

function fallbackMessage(reason?: AnalysisFallbackReason): string {
  const messages: Record<AnalysisFallbackReason, string> = {
    busy: "別のページを解析中です。少し待ってからもう一度お試しください。",
    "invalid-image": "画像形式を読み取れませんでした。別の写真でお試しください。",
    "cli-unavailable": "解析機能を起動できませんでした。設定を確認してください。",
    "auth-required": "解析機能の認証が必要です。Codexへログインしてください。",
    "model-unavailable": "GPT-5.6を利用できません。依存関係を更新し、ChatGPTプランのモデル利用状況を確認してください。",
    timeout: "解析に時間がかかりました。もう一度お試しください。",
    "process-failed": "解析を完了できませんでした。もう一度お試しください。",
    "invalid-output": "解析結果を読み取れませんでした。もう一度お試しください。",
  };
  return reason ? messages[reason] : "解析を完了できませんでした。";
}

app.get("/api/health", (_req, res) => res.json({
  ok: true,
  codex: codexLaunch().display,
  llm: {
    engine: "Codex CLI",
    model: CODEX_MODEL,
    executable: codexLaunch().display,
    authMode: codexAuthMode(),
    subscriptionOnly: true,
    ready: codexAuthMode() === "chatgpt",
  },
  speech: "browser",
}));

// The browser cannot reliably infer the computer's LAN address when the app
// was opened through localhost. Expose the usable IPv4 addresses so the PC
// can build a link that a phone on the same Wi-Fi can actually open.
app.get("/api/network-info", (_req, res) => {
  const addresses = Object.values(networkInterfaces())
    .flatMap((entries) => entries ?? [])
    .filter((entry) => entry.family === "IPv4" && !entry.internal)
    .map((entry) => entry.address);

  res.json({ addresses, serverPort: PORT, securePort: SECURE_PORT });
});

app.post("/api/analyze", async (req, res) => {
  const dataUrl = z.string().max(MAX_IMAGE_DATA_URL_LENGTH).safeParse(req.body?.dataUrl);
  if (!dataUrl.success) return res.status(400).json({ message: "Invalid image data" });
  res.json(await runAnalysis(dataUrl.data));
});

type Peer = { socket: WebSocket; role: "pc" | "mobile"; roomId: string };
const rooms = new Map<string, Set<Peer>>();
const wss = new WebSocketServer({ noServer: true, maxPayload: 8_000_000 });

function isImageDataUrl(value: unknown): value is string {
  return typeof value === "string"
    && value.length <= MAX_IMAGE_DATA_URL_LENGTH
    && /^data:image\/(?:jpeg|jpg|png|webp);base64,/i.test(value);
}

function broadcast(roomId: string, payload: unknown, except?: WebSocket) {
  for (const peer of rooms.get(roomId) ?? []) {
    if (peer.socket !== except) send(peer.socket, payload);
  }
}

wss.on("connection", (socket) => {
  let peer: Peer | undefined;

  socket.on("message", async (raw) => {
    try {
      const message = JSON.parse(raw.toString()) as {
        type?: string;
        roomId?: string;
        role?: string;
        dataUrl?: string;
        capturedAt?: number;
      };

      if (message.type === "join") {
        const roomId = String(message.roomId ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
        const role = message.role === "mobile" ? "mobile" : "pc";
        if (!roomId) return send(socket, { type: "error", message: "Room ID is required" });

        peer = { socket, roomId, role };
        if (!rooms.has(roomId)) rooms.set(roomId, new Set());
        rooms.get(roomId)!.add(peer);

        send(socket, {
          type: "joined",
          roomId,
          role,
          peerPresent: [...rooms.get(roomId)!].some((item) => item.role !== role),
        });
        broadcast(roomId, { type: "peer", role, connected: true }, socket);
      } else if (peer && message.type === "frame" && isImageDataUrl(message.dataUrl)) {
        broadcast(peer.roomId, {
          type: "frame",
          dataUrl: message.dataUrl,
          capturedAt: Number(message.capturedAt ?? Date.now()),
        }, socket);
      } else if (peer && message.type === "analyze" && isImageDataUrl(message.dataUrl)) {
        broadcast(peer.roomId, { type: "analysis-status", status: "processing", message: "Analyzing page..." });
        const analysis = await runAnalysis(message.dataUrl);
        broadcast(peer.roomId, {
          type: "analysis",
          result: analysis.result,
          source: analysis.source,
          fallbackReason: analysis.fallbackReason,
        });
        broadcast(peer.roomId, {
          type: "analysis-status",
          status: "complete",
          message: analysis.source === "codex" ? "Codex analysis complete" : fallbackMessage(analysis.fallbackReason),
        });
      } else if (peer && (message.type === "frame" || message.type === "analyze")) {
        send(socket, { type: "error", message: "画像データを読み取れませんでした。JPEG・PNG・WebPを選択してください。" });
      }
    } catch {
      send(socket, { type: "error", message: "Unable to process message" });
    }
  });

  socket.on("close", () => {
    if (!peer) return;
    const room = rooms.get(peer.roomId);
    room?.delete(peer);
    broadcast(peer.roomId, { type: "peer", role: peer.role, connected: false });
    if (room?.size === 0) rooms.delete(peer.roomId);
  });
});

const dist = join(process.cwd(), "dist");
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.use((_req, res) => res.sendFile(join(dist, "index.html")));
}

const lanAddresses = Object.values(networkInterfaces())
  .flatMap((entries) => entries ?? [])
  .filter((entry) => entry.family === "IPv4" && !entry.internal)
  .map((entry) => entry.address);
const httpServer = createServer(app);
const handleUpgrade = (request: import("node:http").IncomingMessage, socket: import("node:stream").Duplex, head: Buffer) => {
  if (request.url?.startsWith("/ws")) {
    wss.handleUpgrade(request, socket, head, (ws) => wss.emit("connection", ws, request));
  } else {
    socket.destroy();
  }
};
httpServer.on("upgrade", handleUpgrade);

const sslCertificate = await getCertificate(
  join(process.cwd(), "node_modules/.vite/basic-ssl-textbook-teacher"),
  "textbook-teacher.local",
  ["localhost", "127.0.0.1", "::1", ...lanAddresses],
  30,
);
const httpsServer = createHttpsServer({ key: sslCertificate, cert: sslCertificate }, app);
httpsServer.on("upgrade", handleUpgrade);

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log("Textbook Teacher server listening on http://0.0.0.0:" + PORT);
});
httpsServer.listen(SECURE_PORT, "0.0.0.0", () => {
  console.log("Textbook Teacher secure server listening on https://0.0.0.0:" + SECURE_PORT);
});
