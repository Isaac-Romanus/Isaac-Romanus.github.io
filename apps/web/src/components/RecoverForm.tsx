"use client";

import { useState } from "react";

export function RecoverForm() {
  const [error, setError] = useState("");
  const [code, setCode] = useState("");

  return (
    <form
      className="auth-card"
      onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        const form = new FormData(event.currentTarget);
        const response = await fetch("/api/auth/recover/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: String(form.get("username") || ""),
            code: String(form.get("code") || ""),
            password: String(form.get("password") || ""),
          }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          setError(data.error || "Recovery failed.");
          return;
        }
        setCode(data.recoveryCode || "");
      }}
    >
      <h1>Recover access</h1>
      <label>
        Username
        <input name="username" required />
      </label>
      <label>
        Recovery code
        <input name="code" required />
      </label>
      <label>
        New password
        <input name="password" type="password" minLength={10} required />
      </label>
      {error ? <p className="error">{error}</p> : null}
      {code ? (
        <p>
          Save this new recovery code. It is shown once: <strong>{code}</strong>
        </p>
      ) : null}
      <button className="btn btn-primary" type="submit">
        Set new password
      </button>
      <a href="/login/">Back to sign in</a>
    </form>
  );
}
