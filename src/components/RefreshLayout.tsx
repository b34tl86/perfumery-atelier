"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Reads the layout again. It holds the menu, the search and what this person may do, and does not follow a change by itself. */
export function RefreshLayout() {
  const router = useRouter();
  useEffect(() => router.refresh(), [router]);
  return null;
}
