"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import InstallButton from "@/components/InstallButton";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("error") === "link") {
      setError(
        "That link is invalid or has expired. Please request a new one.",
      );
    }
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const form = new FormData(e.currentTarget);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: String(form.get("email")).trim(),
      password: String(form.get("password")),
    });
    setBusy(false);
    if (error) {
      setError(
        error.message.includes("Email not confirmed")
          ? "Please verify your email first. Check your inbox."
          : error.message,
      );
      return;
    }
    const next = new URLSearchParams(window.location.search).get("next");
    if (next && next.startsWith("/") && !next.startsWith("//")) {
      router.replace(next);
    } else {
      // Spec 4.3: members go to Today, mentors to their mentees, admins to the admin area.
      const { data: auth } = await supabase.auth.getUser();
      const { data: me } = auth.user
        ? await supabase
            .from("profiles")
            .select("roles")
            .eq("id", auth.user.id)
            .maybeSingle<{ roles: string[] }>()
        : { data: null };
      const roles = me?.roles ?? [];
      router.replace(
        roles.includes("member")
          ? "/today"
          : roles.includes("admin")
            ? "/admin"
            : roles.includes("mentor")
              ? "/mentor"
              : "/today",
      );
    }
    router.refresh();
  }

  return (
    <main className="page narrow stack">
      <h1>Log in</h1>
      <form className="card stack" onSubmit={onSubmit}>
        <label className="field">
          <span>Email</span>
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        {error && (
          <div className="banner error" role="alert">
            {error}
          </div>
        )}
        <button className="btn btn-primary block" disabled={busy}>
          {busy ? "Logging in…" : "Log in"}
        </button>
      </form>
      <p className="muted">
        <Link href="/forgot-password">Forgot password?</Link> · New here?{" "}
        <Link href="/register">Register</Link>
      </p>
      <section className="card stack" aria-labelledby="install-title">
        <h2 id="install-title">Put it on your phone</h2>
        <p className="muted">
          Install Light Growth Academy so it opens full screen from your home
          screen, like any other app.
        </p>
        <InstallButton fullWidth />
      </section>
      <p className="muted">
        <Link href="/">← Back to the home page</Link>
      </p>
    </main>
  );
}
