"use client";

import { useState } from "react";

export function AccountForms() {
  const [message, setMessage] = useState("");
  const [profiles, setProfiles] = useState<Array<{ id: string; name: string }>>([]);
  const [raw, setRaw] = useState("");

  return (
    <div className="account-grid">
      <form
        className="qb-setup-form"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const response = await fetch("/api/auth/password/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              currentPassword: String(form.get("currentPassword") || ""),
              newPassword: String(form.get("newPassword") || ""),
            }),
          });
          const data = await response.json();
          setMessage(response.ok ? "Password changed. Other sessions were signed out." : data.error || "Could not change password.");
        }}
      >
        <h2>Change password</h2>
        <label>Current password<input name="currentPassword" type="password" required /></label>
        <label>New password<input name="newPassword" type="password" minLength={10} required /></label>
        <button className="btn btn-primary" type="submit">Change password</button>
      </form>

      <form
        className="qb-setup-form"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const file = (form.elements.namedItem("backup") as HTMLInputElement).files?.[0];
          if (!file) return;
          const text = await file.text();
          setRaw(text);
          const response = await fetch("/api/progress/import/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ raw: text, listOnly: true }),
          });
          const data = await response.json();
          if (!response.ok) {
            setMessage(data.error || "Could not read the backup.");
            return;
          }
          setProfiles(data.profiles || []);
        }}
      >
        <h2>Import one profile</h2>
        <p className="muted">Choose a version 1 JSON export from the current dashboard, then pick one profile.</p>
        <input name="backup" type="file" accept="application/json,.json" />
        <button className="btn btn-secondary" type="submit">Read profiles</button>
      </form>

      {profiles.length ? (
        <form
          className="qb-setup-form"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const response = await fetch("/api/progress/import/", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                raw,
                profileId: String(form.get("profileId") || ""),
                replace: form.get("replace") === "on",
              }),
            });
            const data = await response.json();
            setMessage(response.ok ? `Imported ${JSON.stringify(data.imported)}` : data.error || "Import failed.");
          }}
        >
          <label>
            Profile
            <select name="profileId">
              {profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>{profile.name}</option>
              ))}
            </select>
          </label>
          <label><input type="checkbox" name="replace" /> Replace existing server progress</label>
          <button className="btn btn-primary" type="submit">Import profile</button>
        </form>
      ) : null}

      <p><a className="btn btn-secondary" href="/api/progress/export/">Export progress</a></p>
      <button
        type="button"
        className="btn btn-secondary"
        onClick={async () => {
          if (!confirm("Delete saved progress for this account?")) return;
          const response = await fetch("/api/progress/delete/", { method: "POST" });
          setMessage(response.ok ? "Progress deleted." : "Could not delete progress.");
        }}
      >
        Delete progress
      </button>
      {message ? <p>{message}</p> : null}
    </div>
  );
}
