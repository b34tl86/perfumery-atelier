"use client";

import { useState } from "react";
import { signIn, signUp } from "@/lib/auth-client";
import { Button } from "@/components/ui";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (isSignUp) {
        await signUp.email({ email, password, name: name || "Perfumer" });
      }
      const res = await signIn.email({ email, password });
      if (res?.error) {
        setError(res.error.message);
      } else {
        window.location.href = "/";
      }
    } catch (err: any) {
      setError(err.message || "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6">
      <div className="w-full max-w-sm rounded border border-ink-700 bg-ink-900 p-8 shadow-2xl">
        <h1 className="text-xl font-bold text-bright mb-2">Atelier</h1>
        <p className="text-[12px] text-mute mb-6">
          {isSignUp ? "Create a new secure bench" : "Sign in to access your bench"}
        </p>
        
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {isSignUp && (
            <div>
              <label className="text-[11px] font-medium text-dim uppercase tracking-wider">Name</label>
              <input 
                type="text" 
                value={name} 
                onChange={(e) => setName(e.target.value)} 
                className="mt-1 w-full rounded border border-ink-700 bg-ink-950 px-3 py-2 text-[13px] text-bright focus:border-gold focus:outline-none"
              />
            </div>
          )}
          <div>
            <label className="text-[11px] font-medium text-dim uppercase tracking-wider">Email</label>
            <input 
              type="email" 
              value={email} 
              onChange={(e) => setEmail(e.target.value)} 
              className="mt-1 w-full rounded border border-ink-700 bg-ink-950 px-3 py-2 text-[13px] text-bright focus:border-gold focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-dim uppercase tracking-wider">Password</label>
            <input 
              type="password" 
              value={password} 
              onChange={(e) => setPassword(e.target.value)} 
              className="mt-1 w-full rounded border border-ink-700 bg-ink-950 px-3 py-2 text-[13px] text-bright focus:border-gold focus:outline-none"
              required
            />
          </div>
          
          {error && <p className="text-[11px] text-danger">{error}</p>}
          
          <Button type="submit" variant="primary" disabled={loading}>
            {loading ? "Authenticating..." : (isSignUp ? "Create Account" : "Sign In")}
          </Button>
        </form>
        
        <div className="mt-6 border-t border-ink-700 pt-4 text-center">
          <button 
            type="button"
            onClick={() => setIsSignUp(!isSignUp)}
            className="text-[11px] text-gold hover:underline"
          >
            {isSignUp ? "Already have an account? Sign In" : "Need an account? Sign Up"}
          </button>
        </div>
      </div>
    </main>
  );
}
