/** What a failed sign-in hands back to the form. A success never returns: it redirects. */
export interface SignInState {
  error?: "wrong" | "wait";
  /** What was typed, so one wrong password does not mean retyping the email too. */
  email?: string;
}

/** What a refused code hands back. "expired" means signing in has to start again. */
export interface CodeState {
  error?: "wrong" | "wait" | "expired";
}
