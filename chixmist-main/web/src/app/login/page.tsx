"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const supabase = supabaseBrowser();
    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setMsg({ text: error.message, error: true });
        setBusy(false);
        return;
      }
      router.replace("/dashboard");
      router.refresh();
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });
      setBusy(false);
      if (error) return setMsg({ text: error.message, error: true });
      if (data.session) {
        router.replace("/dashboard");
        router.refresh();
      } else {
        setMsg({ text: "Account created. Check your email to confirm it, then sign in.", error: false });
        setMode("signin");
      }
    }
  };

  return (
    <div className="grid min-h-screen place-items-center bg-[var(--bg)] p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="inline-flex items-center gap-2 text-lg font-bold tracking-wide">
            <Mail className="size-5" /> CHIXMIST
          </div>
          <p className="mt-1 text-xs text-muted">Environmental Monitoring &amp; Misting for Poultry Transport Trucks</p>
        </div>
        <form onSubmit={submit} className="card space-y-4 p-6">
          <h1 className="text-lg font-semibold">{mode === "signin" ? "Sign in" : "Create account"}</h1>
          {mode === "signup" && (
            <div>
              <label className="label">Full name</label>
              <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </div>
          )}
          <div>
            <label className="label">Email</label>
            <input type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </div>
          <div>
            <label className="label">Password</label>
            <input
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={mode === "signup" ? 8 : undefined}
              required
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
            />
          </div>
          {msg && <p className={`text-xs ${msg.error ? "text-bad" : "text-ok"}`}>{msg.text}</p>}
          <button className="btn-primary w-full justify-center py-2" disabled={busy}>
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
          </button>
          <p className="text-center text-[11px] text-muted">
            {mode === "signin" ? "No account yet?" : "Already have an account?"}{" "}
            <button
              type="button"
              className="font-medium text-fg underline"
              onClick={() => {
                setMode(mode === "signin" ? "signup" : "signin");
                setMsg(null);
              }}
            >
              {mode === "signin" ? "Create one" : "Sign in"}
            </button>
          </p>
        </form>
        <p className="mt-4 text-center text-[10px] text-muted">
          University of Science and Technology of Southern Philippines · CITC
        </p>
      </div>
    </div>
  );
}
