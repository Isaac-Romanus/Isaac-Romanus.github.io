"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Doc = {
  title: string;
  url: string;
  field: string;
  fieldSlug: string;
  synonyms: string;
  tags: string;
  summary: string;
  facts: string;
  body: string;
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlightMatch(text: string, query: string) {
  const terms = query.trim().split(/\s+/).filter(Boolean).map(escapeRegExp);
  if (!terms.length || !text) return text;
  const pattern = new RegExp(`(${terms.join("|")})`, "ig");
  const parts = text.split(pattern);
  return parts.map((part, index) =>
    terms.some((term) => new RegExp(`^${term}$`, "i").test(part)) ? <mark key={index}>{part}</mark> : part,
  );
}

function snippet(doc: Doc, query: string): string {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const sources = [doc.summary, doc.synonyms, doc.facts, doc.body].filter(Boolean);
  let source = "";
  let at = -1;
  for (const candidate of sources) {
    const lower = candidate.toLowerCase();
    const found = terms.map((term) => lower.indexOf(term)).find((index) => index >= 0);
    if (found !== undefined) {
      source = candidate;
      at = found;
      break;
    }
  }
  if (at < 0) return "";
  const start = Math.max(0, at - 24);
  return `${start > 0 ? "…" : ""}${source.slice(start, start + 90).trim()}${start + 90 < source.length ? "…" : ""}`;
}

export function SearchBox({ field }: { field?: string }) {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "/" && !(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLTextAreaElement)) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  async function ensureDocs() {
    if (docs) return;
    const response = await fetch("/api/search/");
    if (!response.ok) return;
    const data = (await response.json()) as Doc[];
    setDocs(field ? data.filter((doc) => doc.fieldSlug === field) : data);
  }

  const results = useMemo(() => {
    if (!docs || !query.trim()) return [];
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return docs
      .map((doc) => {
        const hay = `${doc.title} ${doc.synonyms} ${doc.tags} ${doc.field} ${doc.summary} ${doc.facts} ${doc.body}`.toLowerCase();
        const score = terms.reduce((sum, term) => sum + (hay.includes(term) ? 1 : 0), 0);
        const titleHit = terms.some((term) => doc.title.toLowerCase().includes(term));
        return { doc, score: score + (titleHit ? 2 : 0) };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((item) => item.doc);
  }, [docs, query]);

  return (
    <div className="search" role="search">
      <input
        ref={inputRef}
        className="search-input"
        type="search"
        placeholder="Search entries…"
        aria-label="Search entries"
        aria-autocomplete="list"
        aria-expanded={open && results.length > 0}
        value={query}
        onFocus={() => {
          void ensureDocs();
          setOpen(true);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setActive(0);
          void ensureDocs();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((value) => Math.min(results.length - 1, value + 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((value) => Math.max(0, value - 1));
          } else if (event.key === "Enter" && results[active]) {
            window.location.href = results[active].url;
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {open && query && (
        <div className="search-results" role="listbox" aria-label="Search results">
          {results.length === 0 && <p className="muted small" style={{ padding: 10 }}>No matches.</p>}
          {results.map((doc, index) => (
            <a key={doc.url} href={doc.url} role="option" aria-selected={index === active} className={index === active ? "is-active" : ""}>
              <strong>{highlightMatch(doc.title, query)}</strong>
              <div className="muted small">{highlightMatch(doc.field, query)}</div>
              {snippet(doc, query) ? <div className="search-snippet">{highlightMatch(snippet(doc, query), query)}</div> : null}
            </a>
          ))}
        </div>
      )}
      <div className="visually-hidden" aria-live="polite">
        {query ? `${results.length} results` : ""}
      </div>
    </div>
  );
}
