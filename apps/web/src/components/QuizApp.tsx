"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ReadingPanel, type ReadingContent } from "@/components/ReadingPanel";
import { formatExamTime } from "@/lib/exam-time";
import { currentNavigationType, leftMarkerKey, shouldResumeSavedSession } from "@/lib/quiz-resume";

type Option = { key: string; text: string };
type ImageItem = { src: string; alt: string; caption: string; sourceUrl?: string; originalSrc?: string };
type Reveal = {
  correct: boolean;
  correctKey: string;
  selectedKey: string;
  explanations: Array<{ key: string; correct: boolean; selected: boolean; text: string }>;
  reading: ReadingContent;
  openReadingPanel: boolean;
};
type Question = {
  id: string;
  stem: string;
  images: ImageItem[];
  chapter: string | null;
  sourceUrl: string | null;
  relatedDisease: string | null;
  options: Option[];
  flagged: boolean;
  selectedKey: string | null;
  reveal: Reveal | null;
};
type Session = {
  id: string;
  mode: string;
  index: number;
  finished: boolean;
  remainingMs: number | null;
  timerMinutes: number;
  questions: Question[];
  examResult: {
    total: number;
    correct: number;
    pct: number;
    review: Array<{
      id: string;
      stem: string;
      selected: string | null;
      correct: boolean;
      correctKey: string | null;
      explanations: Reveal["explanations"];
      reading: ReadingContent | null;
    }>;
  } | null;
};

function modeLabel(mode: string): string {
  const labels: Record<string, string> = {
    practice: "Practice",
    review: "Review wrong",
    unanswered: "Unanswered only",
    leitner: "Leitner",
    exam: "Exam",
    mixed: "Mixed quiz",
    tag: "Tag quiz",
    flagged: "Flagged",
  };
  return labels[mode] || mode;
}

function storageKey(): string {
  return `pn-quiz:${window.location.search}`;
}

let activeQuizSearch: string | null = null;

function QuestionFigure({ image, index }: { image: ImageItem; index: number }) {
  const original = image.originalSrc || image.src;
  const [src, setSrc] = useState(image.src);
  const [triedSource, setTriedSource] = useState(false);
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <figure className="qb-question-image figure is-broken">
        <p className="qb-image-error">
          Image unavailable.{" "}
          <a href={original} target="_blank" rel="noopener noreferrer">
            Open image link
          </a>
        </p>
        {image.caption ? (
          <figcaption>
            <span className="fig-caption">{image.caption}</span>
          </figcaption>
        ) : null}
      </figure>
    );
  }

  return (
    <figure className="qb-question-image figure">
      <button type="button" className="figure-zoom" data-full={src} aria-label={`Open image ${index + 1} in zoom viewer`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={image.alt || image.caption || "Question image"}
          referrerPolicy="no-referrer"
          onError={() => {
            if (!triedSource && image.sourceUrl && image.sourceUrl !== src) {
              setTriedSource(true);
              setSrc(image.sourceUrl);
              return;
            }
            setFailed(true);
          }}
        />
      </button>
      {image.caption ? (
        <figcaption>
          <span className="fig-caption">{image.caption}</span>
        </figcaption>
      ) : null}
    </figure>
  );
}

export function QuizApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelContent, setPanelContent] = useState<ReadingContent | null>(null);
  const [announce, setAnnounce] = useState("");
  const [remaining, setRemaining] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const nextRef = useRef<HTMLButtonElement>(null);
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const finishing = useRef(false);

  const persistIndex = useCallback(async (sessionId: string, nextIndex: number) => {
    await fetch(`/api/quiz/sessions/${sessionId}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ index: nextIndex }),
    });
  }, []);

  const applySession = useCallback((data: Session, openPanel: boolean) => {
    setSession(data);
    setIndex(data.index || 0);
    const current = data.questions[data.index || 0];
    setSelected(current?.selectedKey || current?.reveal?.selectedKey || null);
    setRemaining(data.remainingMs);
    if (openPanel && current?.reveal?.openReadingPanel && current.reveal.reading) {
      setPanelContent(current.reveal.reading);
      returnFocus.current = nextRef.current;
      setPanelOpen(true);
      setAnnounce("Answer incorrect. Further reading is available.");
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payload = {
      mode: params.get("mode") || "practice",
      sid: params.get("sid"),
      sids: params.get("sids") || params.get("sid"),
      count: params.get("count"),
      tag: params.get("tag"),
      timer: params.get("timer"),
      field: params.get("field"),
      related: params.get("related"),
      qid: params.get("qid"),
    };
    const existing = sessionStorage.getItem(storageKey());
    const leftQuiz = sessionStorage.getItem(leftMarkerKey(window.location.search)) === "1";
    const navigationType = currentNavigationType();
    const resume = existing
      ? fetch(`/api/quiz/sessions/${existing}/`).then(async (response) => {
          if (!response.ok) return null;
          return (await response.json()) as Session;
        })
      : Promise.resolve(null);

    resume
      .then(async (saved) => {
        if (saved && shouldResumeSavedSession(saved, navigationType, leftQuiz)) return saved;
        sessionStorage.removeItem(storageKey());
        sessionStorage.removeItem(leftMarkerKey(window.location.search));
        const response = await fetch("/api/quiz/sessions/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (response.status === 401) {
          window.location.href = "/login/";
          return null;
        }
        if (!response.ok) throw new Error("Could not start the quiz.");
        const created = (await response.json()) as Session;
        sessionStorage.setItem(storageKey(), created.id);
        return created;
      })
      .then((data) => {
        if (data) {
          applySession(
            data,
            Boolean(!data.finished && data.questions[data.index]?.reveal?.openReadingPanel),
          );
        }
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [applySession]);

  useEffect(() => {
    const search = window.location.search;
    activeQuizSearch = search;
    let unloading = false;
    const onHide = () => {
      unloading = true;
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      if (unloading) return;
      if (activeQuizSearch === search) activeQuizSearch = null;
      window.setTimeout(() => {
        if (activeQuizSearch === search) return;
        sessionStorage.setItem(leftMarkerKey(search), "1");
        sessionStorage.removeItem(`pn-quiz:${search}`);
      }, 0);
    };
  }, []);

  useEffect(() => {
    if (remaining === null || !session || session.mode !== "exam" || session.finished) return;
    const timer = window.setInterval(() => {
      setRemaining((value) => {
        if (value === null) return value;
        if (value <= 1000) {
          window.clearInterval(timer);
          void finishExam();
          return 0;
        }
        return value - 1000;
      });
    }, 1000);
    return () => window.clearInterval(timer);
    // finishExam is stable enough for this countdown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id, session?.finished]);

  async function refresh(sessionId: string) {
    const response = await fetch(`/api/quiz/sessions/${sessionId}/`);
    if (!response.ok) return;
    applySession((await response.json()) as Session, false);
  }

  async function endSession() {
    if (session) {
      sessionStorage.removeItem(storageKey());
      await fetch(`/api/quiz/sessions/${session.id}/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ end: true }),
      });
    }
    window.location.href = "/questionbank/";
  }

  async function submit() {
    if (submitting) return;
    if (!session || !selected) {
      setError("Select an answer.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await submitAnswer();
    } finally {
      setSubmitting(false);
    }
  }

  async function submitAnswer() {
    if (!session || !selected) return;
    const question = session.questions[index];
    if (session.mode === "exam") {
      const response = await fetch("/api/quiz/exam/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.id, questionId: question.id, selectedKey: selected }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Could not save the answer.");
        return;
      }
      if (data.finished) {
        await refresh(session.id);
        return;
      }
      const nextIndex = Math.min(session.questions.length - 1, index + 1);
      setIndex(nextIndex);
      const nextQuestion = session.questions[nextIndex];
      setSelected(nextQuestion?.selectedKey || null);
      void persistIndex(session.id, nextIndex);
      if (index >= session.questions.length - 1) await finishExam();
      return;
    }
    const response = await fetch("/api/quiz/submit/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: session.id, questionId: question.id, selectedKey: selected }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not submit the answer.");
      return;
    }
    await refresh(session.id);
    if (data.openReadingPanel && data.reading) {
      setPanelContent(data.reading);
      returnFocus.current = nextRef.current;
      setPanelOpen(true);
      setAnnounce("Answer incorrect. Further reading is available.");
    } else if (data.reading) {
      setPanelContent(data.reading);
    }
  }

  async function finishExam() {
    if (!session || finishing.current) return;
    finishing.current = true;
    const question = session.questions[index];
    if (selected && session.mode === "exam") {
      await fetch("/api/quiz/exam/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.id, questionId: question.id, selectedKey: selected }),
      });
    }
    const response = await fetch("/api/quiz/exam/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: session.id, finish: true }),
    });
    if (response.ok) await refresh(session.id);
    finishing.current = false;
  }

  async function toggleFlag() {
    if (!session) return;
    const question = session.questions[index];
    await fetch("/api/flags/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId: question.id }),
    });
    await refresh(session.id);
  }

  function go(nextIndex: number) {
    if (!session) return;
    setPanelOpen(false);
    setIndex(nextIndex);
    const question = session.questions[nextIndex];
    setSelected(question?.selectedKey || question?.reveal?.selectedKey || null);
    setPanelContent(question?.reveal?.reading || null);
    void persistIndex(session.id, nextIndex);
  }

  if (loading) return <p className="empty-state">Loading questions…</p>;
  if (error && !session) return <p className="error">{error}</p>;
  if (!session || session.questions.length === 0) {
    return (
      <p className="qb-empty">
        No questions match this session. <a href="/questionbank/">Back to question bank</a>
      </p>
    );
  }

  if (session.finished && session.examResult) {
    return (
      <div className="qb-exam-results">
        <h2>
          {session.examResult.correct} / {session.examResult.total} ({session.examResult.pct}%)
        </h2>
        <p className="muted">Exam complete. Review your answers below.</p>
        {session.examResult.review.map((row, rowIndex) => (
          <details key={row.id} className="qb-explanation" open={!row.correct}>
            <summary>
              <strong>Q{rowIndex + 1}:</strong>{" "}
              {row.correct ? "Correct" : `Incorrect (you: ${row.selected || "—"}, answer: ${row.correctKey})`}
            </summary>
            <p>{row.stem}</p>
            {row.explanations.map((item) => (
              <p key={item.key}>
                <strong>
                  {item.key}
                  {item.correct ? " (correct)" : ""}
                </strong>{" "}
                {item.text}
              </p>
            ))}
            {!row.correct && row.reading ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={(event) => {
                  setPanelContent(row.reading);
                  returnFocus.current = event.currentTarget;
                  setPanelOpen(true);
                }}
              >
                Further reading
              </button>
            ) : null}
          </details>
        ))}
        <p>
          <a
            className="btn btn-secondary"
            href="/questionbank/"
            onClick={() => sessionStorage.removeItem(storageKey())}
          >
            Back to question bank
          </a>
        </p>
        <ReadingPanel content={panelContent} open={panelOpen} onClose={() => setPanelOpen(false)} returnFocus={returnFocus.current} />
      </div>
    );
  }

  const question = session.questions[index];
  const reveal = question.reveal;
  const examMode = session.mode === "exam";
  const total = session.questions.length;
  const pct = total ? Math.round(((index + 1) / total) * 100) : 0;

  return (
    <div className="qb-quiz-app">
      <header className="qb-quiz-header">
        <div className="qb-quiz-meta">
          <span className="badge">{modeLabel(session.mode)}</span>
          <span className="muted">
            Question {index + 1} of {total}
          </span>
        </div>
        <div className="qb-quiz-tools">
          {remaining !== null && examMode ? (
            <span className={`qb-exam-timer${remaining <= 60000 ? " is-low" : ""}`} aria-live="polite">
              {formatExamTime(remaining)}
            </span>
          ) : null}
          {!examMode ? (
            <button type="button" className="btn btn-ghost btn-sm" aria-pressed={question.flagged} onClick={() => void toggleFlag()}>
              {question.flagged ? "Flagged" : "Flag"}
            </button>
          ) : null}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void endSession()}>
            End session
          </button>
        </div>
      </header>
      <div className="qb-progress" aria-hidden="true">
        <div className="qb-progress-bar" style={{ width: `${pct}%` }} />
      </div>
      <p className="muted small" aria-live="polite">
        {index + 1} / {total} · {pct}%
      </p>
      <div className="visually-hidden" aria-live="assertive">
        {announce}
      </div>
      <article className="qb-question-card">
        <div className="qb-stem">{question.stem}</div>
        {question.images.length > 0 ? (
          <div className="qb-image-gallery">
            {question.images.map((image, imageIndex) => (
              <QuestionFigure key={`${question.id}-${imageIndex}`} image={image} index={imageIndex} />
            ))}
          </div>
        ) : null}
        <form
          className="qb-options"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {question.options.map((option) => {
            const isSelected = (reveal?.selectedKey || selected) === option.key;
            const showReveal = Boolean(reveal) && !examMode;
            const isCorrect = showReveal && reveal?.correctKey === option.key;
            const isWrong = showReveal && isSelected && !reveal?.correct;
            return (
              <label
                key={option.key}
                className={`qb-option${isCorrect ? " is-correct is-reveal-correct" : ""}${isWrong ? " is-wrong" : ""}`}
              >
                <input
                  type="radio"
                  name="qb-answer"
                  value={option.key}
                  checked={selected === option.key}
                  disabled={Boolean(reveal) && !examMode}
                  onChange={() => setSelected(option.key)}
                />
                <span>{option.text}</span>
                <span className="qb-option-key" aria-hidden="true">
                  {option.key}.
                </span>
                {isCorrect ? <span className="qb-mark">Correct answer</span> : null}
                {isWrong ? <span className="qb-mark">Incorrect</span> : null}
              </label>
            );
          })}
          {error ? <p className="error">{error}</p> : null}
          <div className="qb-quiz-actions">
            <button type="button" className="btn btn-secondary" disabled={index <= 0} onClick={() => go(index - 1)}>
              Previous
            </button>
            {(!reveal || examMode) && (
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {examMode ? "Save answer" : "Submit answer"}
              </button>
            )}
            {reveal && !examMode ? (
              <button
                ref={nextRef}
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  if (index >= total - 1) void endSession();
                  else go(index + 1);
                }}
              >
                {index >= total - 1 ? "Finish" : "Next question"}
              </button>
            ) : null}
            {examMode ? (
              <button type="button" className="btn btn-primary" onClick={() => void finishExam()}>
                {index >= total - 1 ? "Finish exam" : "Finish early"}
              </button>
            ) : null}
            {reveal ? (
              <button
                ref={openButtonRef}
                type="button"
                className="btn btn-secondary"
                onClick={(event) => {
                  setPanelContent(reveal.reading);
                  returnFocus.current = event.currentTarget;
                  setPanelOpen(true);
                }}
              >
                Further reading
              </button>
            ) : null}
          </div>
        </form>
        {reveal && !examMode ? (
          <div className="qb-explanations">
            {reveal.explanations.map((item) => (
              <div key={item.key} className={`qb-explanation${item.correct ? " is-correct" : ""}${item.selected && !item.correct ? " is-wrong" : ""}`}>
                <strong>
                  {item.key}
                  {item.correct ? " (correct)" : ""}
                </strong>{" "}
                {item.text}
              </div>
            ))}
          </div>
        ) : null}
        <footer>
          {question.sourceUrl ? (
            <p className="muted">
              Source:{" "}
              <a href={question.sourceUrl} target="_blank" rel="noopener noreferrer">
                PathologyOutlines.com
              </a>
              {question.chapter ? ` · ${question.chapter}` : ""} · Content © PathologyOutlines.com, Inc.
            </p>
          ) : null}
          {question.relatedDisease ? (
            <p>
              Related notebook entry: <a href={`/diseases/${question.relatedDisease}/`}>{question.relatedDisease.replace(/-/g, " ")}</a>
            </p>
          ) : null}
        </footer>
      </article>
      <ReadingPanel content={panelContent} open={panelOpen} onClose={() => setPanelOpen(false)} returnFocus={returnFocus.current} />
    </div>
  );
}
