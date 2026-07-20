import { useCallback, useRef } from "react";
import type { LessonLanguage } from "../types";

type SpeechResult = "ended" | "cancelled" | "error" | "unavailable";

// speechSynthesis.getVoices() can be empty until "voiceschanged" fires, so the
// list is cached at module level and refreshed whenever the browser loads voices.
let cachedVoices: SpeechSynthesisVoice[] = [];
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  cachedVoices = window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", () => {
    cachedVoices = window.speechSynthesis.getVoices();
  });
}

function pickVoice(language: LessonLanguage) {
  const voices = cachedVoices.length ? cachedVoices : window.speechSynthesis.getVoices();
  const wanted = language === "ja" ? "ja" : "en";
  const exact = language === "ja" ? "ja-JP" : "en-US";
  const normalized = (voice: SpeechSynthesisVoice) => voice.lang.replace("_", "-");
  return voices.find((voice) => normalized(voice) === exact)
    ?? voices.find((voice) => normalized(voice).startsWith(wanted))
    ?? null;
}

/**
 * SpeechSynthesis is a single, window-wide queue. Keep its ownership and
 * pending start timer at module scope so React effect re-runs or component
 * remounts cannot create independent queues.
 */
const speechController: {
  generation: number;
  owner: symbol | null;
  key: string;
  utterance: SpeechSynthesisUtterance | null;
  startTimer: ReturnType<typeof setTimeout> | null;
  settle: ((result: SpeechResult) => void) | null;
} = {
  generation: 0,
  owner: null,
  key: "",
  utterance: null,
  startTimer: null,
  settle: null,
};

function cancelSpeech(owner?: symbol) {
  if (owner && speechController.owner !== owner) return;
  speechController.generation += 1;
  if (speechController.startTimer) clearTimeout(speechController.startTimer);
  speechController.startTimer = null;
  const settle = speechController.settle;
  speechController.settle = null;
  speechController.utterance = null;
  speechController.owner = null;
  speechController.key = "";
  settle?.("cancelled");
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export function useSpeech() {
  const ownerRef = useRef(Symbol("speech-owner"));

  const stop = useCallback(() => {
    cancelSpeech(ownerRef.current);
  }, []);

  const speak = useCallback((text: string, key = text, language: LessonLanguage = "en"): Promise<SpeechResult> => {
    if (!text) return Promise.resolve("cancelled");
    if (!("speechSynthesis" in window)) return Promise.resolve("unavailable");
    if (speechController.owner === ownerRef.current && speechController.key === key) {
      return Promise.resolve("cancelled");
    }

    // cancel() is asynchronous in Safari and some Chromium builds. Starting
    // another utterance in the same task can briefly play both voices.
    cancelSpeech();
    const generation = speechController.generation;
    speechController.owner = ownerRef.current;
    speechController.key = key;

    return new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language === "ja" ? "ja-JP" : "en-US";
      let settled = false;
      const settle = (result: SpeechResult) => {
        if (settled) return;
        settled = true;
        if (speechController.settle === settle) speechController.settle = null;
        if (speechController.utterance === utterance) speechController.utterance = null;
        if (result === "error" && speechController.generation === generation) {
          speechController.key = "";
        }
        resolve(result);
      };
      speechController.settle = settle;
      speechController.utterance = utterance;
      utterance.rate = language === "ja" ? 1 : 0.94;
      utterance.pitch = 1.02;
      utterance.voice = pickVoice(language);
      utterance.onend = () => settle("ended");
      utterance.onerror = (event) => settle(
        event.error === "canceled" || event.error === "interrupted" ? "cancelled" : "error",
      );

      // Give the platform queue one macrotask to flush the cancelled
      // utterance. The generation check drops stale starts during rapid UI
      // changes before they ever reach SpeechSynthesis.
      speechController.startTimer = setTimeout(() => {
        speechController.startTimer = null;
        if (
          speechController.generation !== generation
          || speechController.owner !== ownerRef.current
          || speechController.utterance !== utterance
        ) {
          settle("cancelled");
          return;
        }
        window.speechSynthesis.speak(utterance);
      }, 50);
    });
  }, []);

  return { speak, stop };
}
