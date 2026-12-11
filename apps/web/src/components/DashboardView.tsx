"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Dashboard = {
  attempts: number;
  accuracy: number | null;
  stillWrong: number;
  flagged: number;
  leitner: number[];
  bySid: Record<string, { total: number; correct: number }>;
  recent: Array<{ questionId: string; correct: boolean; mode: string; createdAt: number }>;
  wrong: Array<{ questionId: string; bank: string; chapter: string | null; selectedKey: string | null; sid: number | null; stem: string }>;
};

export function DashboardView() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [message, setMessage] = useState("");

  async function load() {
    const response = await fetch("/api/dashboard/");
    if (response.ok) setData(await response.json());
  }

  useEffect(() => {
    void load();
  }, []);

  if (!data) return <p className="muted">Loading summary…</p>;

  return (
    <div>
      <div className="qb-dashboard-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <a className="btn btn-secondary" href="/api/progress/export/">Export backup (JSON)</a>
        <Link className="btn btn-secondary" href="/account/">Import progress</Link>
      </div>
      {message ? <p>{message}</p> : null}
      <div className="qb-summary-grid">
        <article className="qb-summary-card"><h3>Attempts</h3><p className="qb-summary-value">{data.attempts}</p></article>
        <article className="qb-summary-card"><h3>Accuracy</h3><p className="qb-summary-value">{data.accuracy === null ? "—" : `${data.accuracy}%`}</p></article>
        <article className="qb-summary-card">
          <h3>Still wrong</h3>
          <p className="qb-summary-value">{data.stillWrong}</p>
          <Link className="btn btn-ghost btn-sm" href="/questionbank/review/">Review</Link>
        </article>
        <article className="qb-summary-card">
          <h3>Flagged</h3>
          <p className="qb-summary-value">{data.flagged}</p>
          <Link className="btn btn-ghost btn-sm" href="/questionbank/quiz/?mode=flagged">Review flagged</Link>
        </article>
        <article className="qb-summary-card">
          <h3>Leitner boxes</h3>
          <div className="qb-leitner-bars">
            {data.leitner.map((count, index) => (
              <span key={index} title={`Box ${index + 1}: ${count}`}>
                <em>B{index + 1}</em>
                <strong>{count}</strong>
              </span>
            ))}
          </div>
        </article>
      </div>
      <h2>Still-wrong questions</h2>
      <WrongList rows={data.wrong} />
      <h2>By subspecialty</h2>
      <div className="qb-stats-grid">
        {Object.entries(data.bySid).map(([sid, stats]) => (
          <article key={sid} className="qb-stat-card">
            <h3>Subspecialty {sid}</h3>
            <p>Attempts {stats.total}</p>
            <p>Accuracy {stats.total ? Math.round((stats.correct / stats.total) * 100) : 0}%</p>
          </article>
        ))}
      </div>
      <h2>Recent attempts</h2>
      {data.recent.length === 0 ? <p className="muted">No attempts yet.</p> : null}
      {data.recent.map((row, index) => (
        <div key={`${row.questionId}-${index}`} className="qb-recent-item">
          {new Date(row.createdAt).toLocaleString()} · Q {row.questionId} · {row.correct ? "correct" : "wrong"} · {row.mode}
        </div>
      ))}
    </div>
  );
}

export function WrongList({
  rows,
}: {
  rows: Array<{ questionId: string; bank: string; chapter: string | null; selectedKey: string | null; sid: number | null; stem: string }>;
}) {
  if (!rows.length) return <p className="muted">No questions are still wrong.</p>;
  return (
    <div>
      {rows.map((row) => (
        <div key={row.questionId} className="wrong-row">
          <strong>{row.bank}</strong> · {row.chapter || "No chapter"} · last answer {row.selectedKey || "—"}
          <div className="muted small">{row.stem.slice(0, 140)}</div>
          <Link href={`/questionbank/quiz/?mode=practice&sid=${row.sid || ""}&qid=${encodeURIComponent(row.questionId)}`}>Open question</Link>
          {" · "}
          <Link href={`/questionbank/quiz/?mode=review&sid=${row.sid || ""}`}>Review wrong</Link>
        </div>
      ))}
    </div>
  );
}
