"use client";

import { useState } from "react";
import { SUBSPECIALTIES } from "@/lib/banks";

export function MixedForm() {
  const [error, setError] = useState("");
  return (
    <form
      className="qb-setup-form"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const sids = form.getAll("sid").map(String);
        if (sids.length < 2) {
          setError("Select at least two subspecialties.");
          return;
        }
        const params = new URLSearchParams({
          mode: String(form.get("mode") || "practice"),
          sids: sids.join(","),
          count: String(form.get("count") || "20"),
        });
        const tag = String(form.get("tag") || "");
        if (tag) params.set("tag", tag);
        window.location.href = `/questionbank/quiz/?${params.toString()}`;
      }}
    >
      <fieldset>
        <legend>Subspecialties (select 2+)</legend>
        <div className="qb-checkbox-grid">
          {SUBSPECIALTIES.map((sub) => (
            <label key={sub.sid}>
              <input type="checkbox" name="sid" value={sub.sid} /> {sub.name}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        Questions per session
        <input type="number" name="count" min={5} max={200} defaultValue={20} required />
      </label>
      <label>
        Mode
        <select name="mode" defaultValue="practice">
          <option value="practice">Practice (immediate feedback)</option>
          <option value="review">Review wrong only</option>
          <option value="unanswered">Unanswered only</option>
          <option value="leitner">Leitner spaced repetition</option>
        </select>
      </label>
      <label>
        Optional tag filter
        <input name="tag" placeholder="malignant" />
      </label>
      {error ? <p className="error">{error}</p> : null}
      <button className="btn btn-primary" type="submit">Start mixed quiz</button>
    </form>
  );
}
