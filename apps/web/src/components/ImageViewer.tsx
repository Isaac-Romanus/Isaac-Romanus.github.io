"use client";

import { useEffect, useRef, useState } from "react";

type Item = { src: string; alt: string; caption: string };

export function ImageViewer() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [index, setIndex] = useState(0);
  const [scale, setScale] = useState(1);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);
  const [inverted, setInverted] = useState(false);
  const lastFocus = useRef<HTMLElement | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      const button = target?.closest?.(".figure-zoom") as HTMLElement | null;
      if (!button) return;
      event.preventDefault();
      const root = button.closest(".gallery, .qb-image-gallery, .disease-main, .qb-question-card") || document;
      const buttons = Array.from(root.querySelectorAll(".figure-zoom"));
      const collected = buttons.map((node) => {
        const img = node.querySelector("img");
        const fig = node.closest("figure");
        const caption = fig?.querySelector(".fig-caption")?.textContent || "";
        return {
          src: node.getAttribute("data-full") || img?.getAttribute("src") || "",
          alt: img?.getAttribute("alt") || "",
          caption,
        };
      });
      lastFocus.current = document.activeElement as HTMLElement;
      setItems(collected);
      setIndex(Math.max(0, buttons.indexOf(button)));
      setScale(1);
      setTx(0);
      setTy(0);
      setInverted(false);
      setOpen(true);
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        lastFocus.current?.focus();
      } else if (event.key === "ArrowRight") {
        setIndex((value) => (items.length ? (value + 1) % items.length : 0));
        setScale(1);
        setTx(0);
        setTy(0);
      } else if (event.key === "ArrowLeft") {
        setIndex((value) => (items.length ? (value - 1 + items.length) % items.length : 0));
        setScale(1);
        setTx(0);
        setTy(0);
      } else if (event.key === "+" || event.key === "=") {
        setScale((value) => Math.min(16, value * 1.4));
      } else if (event.key === "-") {
        setScale((value) => Math.max(1, value / 1.4));
      } else if (event.key === "0") {
        setScale(1);
        setTx(0);
        setTy(0);
        setInverted(false);
      } else if (event.key.toLowerCase() === "i") {
        setInverted((value) => !value);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, items.length]);

  const current = items[index];

  return (
    <div
      className={`lightbox${open ? " open" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Histology image viewer"
      hidden={!open}
    >
      <div className="lb-toolbar">
        <button type="button" className="lb-btn" onClick={() => setIndex((value) => (items.length ? (value - 1 + items.length) % items.length : 0))} aria-label="Previous image">‹</button>
        <button type="button" className="lb-btn" onClick={() => setScale((value) => Math.max(1, value / 1.4))} aria-label="Zoom out">−</button>
        <span aria-live="polite">{Math.round(scale * 100)}%</span>
        <button type="button" className="lb-btn" onClick={() => setScale((value) => Math.min(16, value * 1.4))} aria-label="Zoom in">+</button>
        <button type="button" className="lb-btn" onClick={() => setIndex((value) => (items.length ? (value + 1) % items.length : 0))} aria-label="Next image">›</button>
        <button type="button" className="lb-btn" onClick={() => { setScale(1); setTx(0); setTy(0); setInverted(false); }}>Reset</button>
        <button type="button" className="lb-btn" onClick={() => setInverted((value) => !value)}>Invert</button>
        <button
          type="button"
          className="lb-btn"
          aria-label="Close viewer"
          onClick={() => {
            setOpen(false);
            lastFocus.current?.focus();
          }}
        >
          ×
        </button>
      </div>
      <div
        className="lb-stage"
        onWheel={(event) => {
          event.preventDefault();
          setScale((value) => Math.min(16, Math.max(1, value * (event.deltaY < 0 ? 1.15 : 1 / 1.15))));
        }}
        onMouseDown={(event) => {
          drag.current = { x: event.clientX, y: event.clientY };
        }}
        onMouseMove={(event) => {
          if (!drag.current || scale <= 1) return;
          setTx((value) => value + event.clientX - drag.current!.x);
          setTy((value) => value + event.clientY - drag.current!.y);
          drag.current = { x: event.clientX, y: event.clientY };
        }}
        onMouseUp={() => {
          drag.current = null;
        }}
      >
        {current && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={current.src}
            alt={current.alt}
            draggable={false}
            referrerPolicy="no-referrer"
            style={{ transform: `translate(${tx}px, ${ty}px) scale(${scale})`, filter: inverted ? "invert(1)" : "none" }}
          />
        )}
      </div>
      <div className="lb-caption">{current ? `${items.length > 1 ? `${index + 1} / ${items.length} · ` : ""}${current.caption}` : ""}</div>
      <div className="lb-hint">Scroll to zoom · drag to pan · arrows move through the gallery · Esc closes</div>
    </div>
  );
}
