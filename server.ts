import "dotenv/config";
import express from "express";
import { createServer } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { getCertificate } from "@vitejs/plugin-basic-ssl";
import { WebSocketServer, WebSocket } from "ws";
import { z } from "zod";
import { existsSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";

const PORT = Number(process.env.PORT ?? 8787);
const SECURE_PORT = Number(process.env.SECURE_PORT ?? PORT + 1);
const app = express();
app.use(express.json({ limit: "8mb" }));

const BoundingBoxSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  width: z.number().min(0).max(1),
  height: z.number().min(0).max(1),
});
const HighlightSchema = z.object({
  id: z.string(),
  type: z.enum(["underline", "marker", "callout"]),
  importance: z.enum(["high", "medium", "low"]),
  text: z.string(),
  reason: z.string(),
  explanation: z.string(),
  speech: z.string(),
  boundingBox: BoundingBoxSchema.nullable().optional(),
  sourceBlockId: z.string().nullable().optional(),
});
const KnowledgeCheckSchema = z.object({
  question: z.string(),
  options: z.array(z.string()).min(3).max(4),
  answerIndex: z.number().int().min(0).max(3),
  explanation: z.string(),
});
const AnalysisResultSchema = z.object({
  pageSummary: z.string(),
  highlights: z.array(HighlightSchema).min(1).max(3),
  knowledgeCheck: KnowledgeCheckSchema.nullable().optional(),
});
type AnalysisResult = z.infer<typeof AnalysisResultSchema>;

// Never claim a subject that is not visible in the submitted image.
const fallbackResult: AnalysisResult = {
  pageSummary: "この画面の内容を読み取れませんでした。",
  highlights: [
    {
      id: "unreadable-page",
      type: "callout",
      importance: "low",
      text: "画面を読み取れませんでした",
      reason: "画像解析を完了できなかったため",
      explanation: "教科書全体が画面に入っているか確認して、もう一度解析してください。",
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

const ANALYSIS_TIMEOUT_MS = 45_000;
const ANALYSIS_PROMPT = [
  "Analyze the attached textbook page as a Japanese tutor.",
  "Return only JSON matching the provided schema; do not include markdown or commentary.",
  "Use Japanese for every user-facing string.",
  "Select up to three of the most educationally important visible points.",
  "Base every statement on the submitted image only; never assume the page is about a particular subject when it is not visible.",
  "For each highlight, explain why it matters, give a short child-friendly explanation and speech text, and include a normalized boundingBox when the text location is visible.",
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

function codexLaunch(): CodexLaunch {
  const configured = process.env.CODEX_BIN?.trim();
  const configuredPath = configured && (existsSync(configured) ? configured : findOnPath(configured));
  const siblingScript = configuredPath?.replace(/\.cmd$/i, ".ps1");
  const scriptPath = process.platform === "win32"
    ? configuredPath?.toLowerCase().endsWith(".ps1")
      ? configuredPath
      : siblingScript && existsSync(siblingScript)
        ? siblingScript
        : configuredPath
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
    command: configured || codexCommand(),
    prefixArgs: [],
    display: configured || codexCommand(),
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

function runCodexProcess(imagePath: string, outputPath: string): Promise<void> {
  const schemaPath = join(process.cwd(), "analysis-result.schema.json");
  const launch = codexLaunch();
  if (!existsSync(schemaPath)) return Promise.reject(new CodexAnalysisError("process-failed"));

  return new Promise((resolve, reject) => {
    let settled = false;
    let stderr = "";
    const childEnv = { ...process.env };
    delete childEnv.OPENAI_API_KEY;
    delete childEnv.CODEX_API_KEY;

    const child = spawn(launch.command, [
      ...launch.prefixArgs,
      "exec",
      "--ignore-user-config",
      "--ephemeral",
      "--sandbox",
      "read-only",
      "--model",
      process.env.CODEX_MODEL ?? "gpt-5.4",
      "--image",
      imagePath,
      "--output-schema",
      schemaPath,
      "--output-last-message",
      outputPath,
      "--cd",
      process.cwd(),
      ANALYSIS_PROMPT,
    ], {
      cwd: process.cwd(),
      env: childEnv,
      shell: false,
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
        reject(new CodexAnalysisError(authFailure ? "auth-required" : "process-failed"));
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
    await runCodexProcess(imagePath, outputPath);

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
    timeout: "解析に時間がかかりました。もう一度お試しください。",
    "process-failed": "解析を完了できませんでした。もう一度お試しください。",
    "invalid-output": "解析結果を読み取れませんでした。もう一度お試しください。",
  };
  return reason ? messages[reason] : "解析を完了できませんでした。";
}

app.get("/api/health", (_req, res) => res.json({
  ok: true,
  codex: codexLaunch().display,
  tts: Boolean(process.env.OPENAI_API_KEY),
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
  const dataUrl = z.string().max(7_500_000).safeParse(req.body?.dataUrl);
  if (!dataUrl.success) return res.status(400).json({ message: "Invalid image data" });
  res.json(await runAnalysis(dataUrl.data));
});

app.post("/api/tts", async (req, res) => {
  const text = z.string().min(1).max(500).safeParse(req.body?.text);
  const apiKey = process.env.OPENAI_API_KEY;
  if (!text.success || !apiKey) return res.status(503).json({ message: "TTS unavailable" });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      signal: controller.signal,
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_TTS_MODEL ?? "gpt-4o-mini-tts",
        voice: process.env.OPENAI_TTS_VOICE ?? "marin",
        input: text.data,
        response_format: "mp3",
      }),
    });
    if (!response.ok) return res.status(502).json({ message: "TTS request failed" });
    res.setHeader("Content-Type", "audio/mpeg");
    res.send(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.status(502).json({ message: "TTS request failed" });
  } finally {
    clearTimeout(timeout);
  }
});

type Peer = { socket: WebSocket; role: "pc" | "mobile"; roomId: string };
const rooms = new Map<string, Set<Peer>>();
const wss = new WebSocketServer({ noServer: true });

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
      } else if (peer && message.type === "frame" && typeof message.dataUrl === "string") {
        broadcast(peer.roomId, {
          type: "frame",
          dataUrl: message.dataUrl,
          capturedAt: Number(message.capturedAt ?? Date.now()),
        }, socket);
      } else if (peer && message.type === "analyze" && typeof message.dataUrl === "string") {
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
