"use client";

import { useState } from "react";
import { SUBSPECIALTIES } from "@/lib/banks";

export function AddQuestionForm() {
  const [status, setStatus] = useState("");
  const [files, setFiles] = useState<File[]>([]);

  return (
    <form
      className="qb-setup-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const correct = String(form.get("correct") || "A");
        const options = ["A", "B", "C", "D", "E"]
          .map((key) => ({
            key,
            text: String(form.get(`option_${key}`) || "").trim(),
            correct: key === correct,
            explanation: String(form.get(`explanation_${key}`) || ""),
          }))
          .filter((option) => option.text);
        const response = await fetch("/api/custom-questions/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            stem: String(form.get("stem") || ""),
            chapter: String(form.get("chapter") || ""),
            sid: Number(form.get("sid") || 6),
            fields: String(form.get("fields") || "").split(",").map((item) => item.trim()).filter(Boolean),
            tags: String(form.get("tags") || "").split(",").map((item) => item.trim()).filter(Boolean),
            relatedDisease: String(form.get("related") || "") || null,
            options,
            imageUrls: String(form.get("imageUrl") || "")
              ? [{ src: String(form.get("imageUrl")), alt: "Question image", caption: "" }]
              : [],
          }),
        });
        const data = await response.json();
        if (!response.ok) {
          setStatus(data.error || "Could not save the question.");
          return;
        }
        for (const file of files.slice(0, 4)) {
          const upload = new FormData();
          upload.set("questionId", data.id);
          upload.set("file", file);
          upload.set("alt", file.name);
          await fetch("/api/custom-questions/", { method: "POST", body: upload });
        }
        setStatus(`Saved question ${data.id}.`);
      }}
    >
      <label>Question stem<textarea name="stem" rows={4} required /></label>
      <label>Chapter / topic<input name="chapter" /></label>
      <label>
        Subspecialty
        <select name="sid" defaultValue={6}>
          {SUBSPECIALTIES.map((sub) => (
            <option key={sub.sid} value={sub.sid}>{sub.name}</option>
          ))}
        </select>
      </label>
      <label>Notebook fields<input name="fields" placeholder="gastrointestinal, liver-pancreas" /></label>
      <label>Tags<input name="tags" /></label>
      <label>Related disease slug<input name="related" /></label>
      <label>Image URL<input name="imageUrl" type="url" /></label>
      <label>
        Upload images
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={(event) => setFiles(Array.from(event.target.files || []))} />
      </label>
      {["A", "B", "C", "D", "E"].map((key) => (
        <fieldset key={key}>
          <legend>Option {key}</legend>
          <input name={`option_${key}`} placeholder="Option text" required={key !== "E"} />
          <label><input type="radio" name="correct" value={key} defaultChecked={key === "A"} /> Correct</label>
          <textarea name={`explanation_${key}`} rows={2} placeholder="Explanation" />
        </fieldset>
      ))}
      <button className="btn btn-primary" type="submit">Save question</button>
      {status ? <p>{status}</p> : null}
    </form>
  );
}
