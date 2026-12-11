"use client";

import { useEffect, useState } from "react";

type TocItem = { id: string; label: string };

function slugify(label: string, index: number, used: Set<string>): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || `section-${index}`;
  let id = base;
  let suffix = 2;
  while (used.has(id) || document.getElementById(id)) {
    id = `${base}-${suffix}`;
    suffix += 1;
  }
  used.add(id);
  return id;
}

export function DiseaseToc() {
  const [items, setItems] = useState<TocItem[]>([]);

  useEffect(() => {
    const main = document.querySelector(".disease-main");
    const body = document.querySelector(".disease-body");
    if (!main) return;
    const used = new Set<string>();
    const next: TocItem[] = [];

    function add(element: Element | null, label: string) {
      if (!element) return;
      if (!element.id) element.id = slugify(label, next.length, used);
      else used.add(element.id);
      next.push({ id: element.id, label });
    }

    const facts = main.querySelector("#quick-facts");
    if (facts) add(facts, facts.getAttribute("data-toc-label") || "Quick facts");

    const histology = main.querySelector("#histology");
    const histologyBeforeBody = Boolean(
      histology && body && histology.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
    if (histology && histologyBeforeBody) add(histology, "Histology");
    if (body) {
      body.querySelectorAll("h2").forEach((heading) => add(heading, heading.textContent || "Section"));
    }
    if (histology && !histologyBeforeBody) add(histology, "Histology");
    setItems(next);
  }, []);

  if (!items.length) return null;
  return (
    <aside className="disease-toc" aria-label="On this page">
      <p className="toc-title">On this page</p>
      <nav id="toc">
        {items.map((item) => (
          <a key={item.id} href={`#${item.id}`}>
            {item.label}
          </a>
        ))}
      </nav>
    </aside>
  );
}
