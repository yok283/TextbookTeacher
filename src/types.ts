import { z } from "zod";

export const BoundingBoxSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  width: z.number().min(0).max(1),
  height: z.number().min(0).max(1),
});

export const HighlightSchema = z.object({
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

export const KnowledgeCheckSchema = z.object({
  question: z.string(),
  options: z.array(z.string()).min(3).max(4),
  answerIndex: z.number().int().min(0).max(3),
  explanation: z.string(),
});

export const AnalysisResultSchema = z.object({
  pageSummary: z.string(),
  highlights: z.array(HighlightSchema).min(1).max(3),
  knowledgeCheck: KnowledgeCheckSchema.nullable().optional(),
});

export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;
export type Highlight = z.infer<typeof HighlightSchema>;
export type KnowledgeCheck = z.infer<typeof KnowledgeCheckSchema>;

export type ClientMessage =
  | { type: "join"; roomId: string; role: "pc" | "mobile" }
  | { type: "frame"; roomId: string; dataUrl: string; capturedAt: number }
  | { type: "analyze"; roomId: string; dataUrl: string };

export type ServerMessage =
  | { type: "joined"; roomId: string; role: "pc" | "mobile"; peerPresent: boolean }
  | { type: "peer"; role: "pc" | "mobile"; connected: boolean }
  | { type: "frame"; dataUrl: string; capturedAt: number }
  | { type: "analysis-status"; status: "processing" | "complete" | "error"; message?: string }
  | { type: "analysis"; result: AnalysisResult; source: "codex" | "fallback"; fallbackReason?: string }
  | { type: "error"; message: string };
