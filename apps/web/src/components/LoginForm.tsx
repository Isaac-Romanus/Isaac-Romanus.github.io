"use client";

import { useState } from "react";

export function LoginForm() {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <form
      className="auth-card"
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError("");
        const form = new FormData(event.currentTarget);
        const response = await fetch("/api/auth/login/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: String(form.get("username") || ""),
            password: String(form.get("password") || ""),
          }),
        });
        const data = await response.json().catch(() => ({}));
        setPending(false);
        if (!response.ok) {
          setError(data.error || "Invalid username or password.");
          return;
        }
        const next = new URLSearchParams(window.location.search).get("next") || "/";
        window.location.href = next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/";
      }}
    >
      <h1>Sign in</h1>
      <p className="muted">Pathology Notebook uses a server account. Registration is closed.</p>
      <label>
        Username
        <input name="username" autoComplete="username" required />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {error ? <p className="error" role="alert">{error}</p> : null}
      <button className="btn btn-primary" type="submit" disabled={pending}>
        Sign in
      </button>
      <a href="/recover/">Forgot password?</a>
    </form>
  );
}
