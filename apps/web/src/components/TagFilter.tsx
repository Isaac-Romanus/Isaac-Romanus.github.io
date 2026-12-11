"use client";

import { useEffect, useMemo, useState } from "react";

export function TagFilter({
  tags,
  children,
}: {
  tags: Array<{ key: string; label: string }>;
  children: React.ReactNode;
}) {
  const [active, setActive] = useState("all");
  const items = useMemo(() => tags, [tags]);

  useEffect(() => {
    const tag = new URLSearchParams(window.location.search).get("tag");
    if (tag) setActive(tag.trim().toLowerCase());
  }, []);

  return (
    <div>
      {items.length > 0 && (
        <div className="tag-filters" role="group" aria-label="Filter by tag">
          <button type="button" className={`tag-filter${active === "all" ? " is-active" : ""}`} onClick={() => setActive("all")}>
            All
          </button>
          {items.map((tag) => (
            <button
              key={tag.key}
              type="button"
              className={`tag-filter${active === tag.key ? " is-active" : ""}`}
              onClick={() => setActive(tag.key)}
            >
              {tag.label}
            </button>
          ))}
        </div>
      )}
      <div
        data-active-tag={active}
        ref={(node) => {
          if (!node) return;
          node.querySelectorAll<HTMLElement>("[data-tags]").forEach((item) => {
            const tagsOnItem = (item.getAttribute("data-tags") || "").split(/\s+/);
            item.hidden = active !== "all" && !tagsOnItem.includes(active);
          });
        }}
      >
        {children}
      </div>
    </div>
  );
}
