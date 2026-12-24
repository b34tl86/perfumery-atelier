"use client";

import { createContext, useContext } from "react";
import type { AIChoice } from "@/lib/aiModels";
import { DEFAULT_BENCH_PREFS, type BenchPrefs } from "@/lib/benchPrefs";

/**
 * The bench's preferences, read once in the root layout and handed to every
 * screen. A component rendered outside the provider gets the defaults, which
 * are how the app behaved before these settings were connected.
 */
const BenchPrefsContext = createContext<BenchPrefs>(DEFAULT_BENCH_PREFS);

/** The AI models that have a key, so a lookup can offer them. */
const AIChoicesContext = createContext<AIChoice[]>([]);

export function BenchPrefsProvider({ value, ai, children }: { value: BenchPrefs; ai: AIChoice[]; children: React.ReactNode }) {
  return (
    <BenchPrefsContext.Provider value={value}>
      <AIChoicesContext.Provider value={ai}>{children}</AIChoicesContext.Provider>
    </BenchPrefsContext.Provider>
  );
}

export const useBenchPrefs = () => useContext(BenchPrefsContext);
export const useAIChoices = () => useContext(AIChoicesContext);
