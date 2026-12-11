"use client";

import { useState } from "react";
import { SUBSPECIALTIES } from "@/lib/banks";

export function ExamForm() {
  const [error, setError] = useState("");
  return (
    <form
      className="qb-setup-form"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const select = form.elements.namedItem("sids") as HTMLSelectElement;
        const sids = Array.from(select.selectedOptions).map((option) => option.value);
        if (!sids.length) {
          setError("Select at least one subspecialty.");
          return;
        }
        const data = new FormData(form);
        const params = new URLSearchParams({
          mode: "exam",
          sids: sids.join(","),
          count: String(data.get("count") || "25"),
        });
        const timer = String(data.get("timer") || "0");
        if (Number(timer) > 0) params.set("timer", timer);
        const tag = String(data.get("tag") || "");
        if (tag) params.set("tag", tag);
        window.location.href = `/questionbank/quiz/?${params.toString()}`;
      }}
    >
      <label>
        Subspecialties
        <select name="sids" multiple size={8} required>
          {SUBSPECIALTIES.map((sub) => (
            <option key={sub.sid} value={sub.sid}>{sub.name}</option>
          ))}
        </select>
      </label>
      <p className="muted">Hold Ctrl or Cmd to select multiple.</p>
      <label>
        Number of questions
        <input type="number" name="count" min={1} max={200} defaultValue={25} required />
      </label>
      <label>
        Timer (minutes, optional)
        <input type="number" name="timer" min={0} max={480} defaultValue={0} />
      </label>
      <label>
        Optional tag filter
        <input name="tag" />
      </label>
      {error ? <p className="error">{error}</p> : null}
      <button className="btn btn-primary" type="submit">Start exam</button>
    </form>
  );
}
