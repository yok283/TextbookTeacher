import { z } from "zod";

export const BoundingBoxSchema = z.object({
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

export const HighlightSchema = z.object({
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

export const KnowledgeCheckSchema = z.object({
  kind: z.enum(["memory", "understanding", "application", "misconception"]).default("memory"),
  question: z.string(),
  options: z.array(z.string()).length(3),
  answerIndex: z.number().int().min(0).max(2),
  explanation: z.string(),
  misconceptionOptionIndex: z.number().int().min(0).max(2).nullable().optional(),
  detectedMisconception: z.string().nullable().optional(),
  reteachStrategy: z.enum(["diagram", "analogy", "short-explanation"]).nullable().optional(),
  reteachExplanation: z.string().nullable().optional(),
  evidenceHighlightId: z.string().nullable().optional(),
  confidence: z.enum(["high", "medium", "low"]).default("high"),
  needsReview: z.boolean().default(false),
});

export const UnderstandingMapItemSchema = z.object({
  concept: z.string(),
  status: z.enum(["mastered", "review", "misconception"]),
  evidence: z.string(),
});

export const AnalysisResultSchema = z.object({
  pageSummary: z.string(),
  learningGoal: z.string(),
  successCriteria: z.string(),
  highlights: z.array(HighlightSchema).min(1).max(3),
  knowledgeCheck: KnowledgeCheckSchema.nullable().optional(),
  understandingMap: z.array(UnderstandingMapItemSchema).max(5).optional().default([]),
});

export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;
export type Highlight = z.infer<typeof HighlightSchema>;
export type KnowledgeCheck = z.infer<typeof KnowledgeCheckSchema>;
export type UnderstandingMapItem = z.infer<typeof UnderstandingMapItemSchema>;
export type LessonLanguage = "en" | "ja";

export type ClientMessage =
  | { type: "join"; roomId: string; role: "pc" | "mobile" }
  | { type: "frame"; roomId: string; dataUrl: string; capturedAt: number }
  | { type: "language"; roomId: string; language: LessonLanguage }
  | { type: "analyze"; roomId: string; dataUrl: string; language?: LessonLanguage };

export type ServerMessage =
  | { type: "joined"; roomId: string; role: "pc" | "mobile"; peerPresent: boolean }
  | { type: "peer"; role: "pc" | "mobile"; connected: boolean }
  | { type: "frame"; dataUrl: string; capturedAt: number }
  | { type: "analysis-status"; status: "processing" | "complete" | "error"; message?: string; language?: LessonLanguage }
  | { type: "analysis"; result: AnalysisResult; source: "codex" | "fallback"; fallbackReason?: string; language?: LessonLanguage }
  | { type: "error"; message: string };
