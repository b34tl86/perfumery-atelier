/** What a refused link form hands back. A success never returns: it redirects. */
export interface LinkState {
  error?: "dead" | "taken" | "failed" | "name" | "short" | "long" | "same" | "mismatch";
  /** What was typed, so a password mistake does not mean retyping the name too. */
  name?: string;
}
