"use client";

import { createContext, useCallback, useContext } from "react";
import { DEFAULT_BENCH_PREFS, type BenchPrefs } from "@/lib/benchPrefs";
import { allows, parsePermissions, type ModuleKey, type Need, type Permissions } from "@/lib/permissions";

/**
 * The bench's preferences, read once in the root layout and handed to every
 * screen. A component rendered outside the provider gets the defaults, which
 * are how the app behaved before these settings were connected.
 */
const BenchPrefsContext = createContext<BenchPrefs>(DEFAULT_BENCH_PREFS);
const PermissionsContext = createContext<Permissions>(parsePermissions(null));
const OwnerContext = createContext(false);

export function BenchPrefsProvider({ value, permissions, owner = false, children }: { value: BenchPrefs; permissions: Permissions; owner?: boolean; children: React.ReactNode }) {
  return (
    <BenchPrefsContext.Provider value={value}>
      <OwnerContext.Provider value={owner}>
        <PermissionsContext.Provider value={permissions}>{children}</PermissionsContext.Provider>
      </OwnerContext.Provider>
    </BenchPrefsContext.Provider>
  );
}

export const useBenchPrefs = () => useContext(BenchPrefsContext);

/** Whether this is the owner, for what is nobody else's: orders, customers and money. The server refuses the rest. */
export const useIsOwner = () => useContext(OwnerContext);

export type Can = (module: ModuleKey, need: Need) => boolean;

/** What this person may do, to decide what to offer. The server refuses the rest whatever is on the screen. */
export function useCan(): Can {
  const p = useContext(PermissionsContext);
  return useCallback((module, need) => allows(p, module, need), [p]);
}
