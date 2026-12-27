"use client";

import { createContext, useContext } from "react";
import { DEFAULT_BENCH_PREFS, type BenchPrefs } from "@/lib/benchPrefs";

/**
 * The bench's preferences, read once in the root layout and handed to every
 * screen. A component rendered outside the provider gets the defaults, which
 * are how the app behaved before these settings were connected.
 */
const BenchPrefsContext = createContext<BenchPrefs>(DEFAULT_BENCH_PREFS);

export function BenchPrefsProvider({ value, children }: { value: BenchPrefs; children: React.ReactNode }) {
  return <BenchPrefsContext.Provider value={value}>{children}</BenchPrefsContext.Provider>;
}

export const useBenchPrefs = () => useContext(BenchPrefsContext);
