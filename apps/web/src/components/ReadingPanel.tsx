"use client";

import { useEffect, useRef } from "react";

export type ReadingContent = {
  title: string;
  chapter: string;
  explanations: Array<{ key: string; correct: boolean; selected: boolean; text: string }>;
  topicUrl: string | null;
  topicLabel: string;
  reviewUrl: string | null;
  attribution: string;
  ownershipNote: string;
};

export function ReadingPanel({
  content,
  open,
  onClose,
  returnFocus,
}: {
  content: ReadingContent | null;
  open: boolean;
  onClose: () => void;
  returnFocus: HTMLElement | null;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>("a, button, [tabindex]:not([tabindex='-1'])"),
      ).filter((node) => !node.hasAttribute("disabled"));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) returnFocus?.focus();
  }, [open, returnFocus]);

  if (!open || !content) return null;

  return (
    <>
      <div className="reading-backdrop" onClick={onClose} />
      <div
        ref={panelRef}
        className="reading-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reading-panel-title"
      >
        <button ref={closeRef} type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          Close
        </button>
        <h2 id="reading-panel-title">{content.title || "Further reading"}</h2>
        {content.chapter ? <p>{content.chapter}</p> : null}
        <h3>Question explanation</h3>
        {content.explanations.map((item) => (
          <p key={item.key} className={`qb-explanation${item.correct ? " is-correct" : ""}${item.selected && !item.correct ? " is-wrong" : ""}`}>
            <strong>
              {item.key}
              {item.correct ? " (correct)" : ""}
              {item.selected && !item.correct ? " (your answer, incorrect)" : ""}
            </strong>{" "}
            {item.text}
          </p>
        ))}
        <div className="reading-links">
          {content.topicUrl ? (
            <a href={content.topicUrl} target="_blank" rel="noopener noreferrer">
              {content.topicLabel || content.topicUrl}
            </a>
          ) : null}
          {content.reviewUrl ? (
            <a href={content.reviewUrl} target="_blank" rel="noopener noreferrer">
              Review page for this bank
            </a>
          ) : null}
        </div>
        <p className="attribution">{content.attribution}</p>
        <p className="muted">{content.ownershipNote}</p>
      </div>
    </>
  );
}
