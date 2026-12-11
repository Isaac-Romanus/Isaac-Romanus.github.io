import Link from "next/link";
import { fieldForSlug, loadTags, tagLabel, type Disease } from "@/lib/notebook";

export function DiseaseCard({ disease }: { disease: Disease }) {
  const field = fieldForSlug(disease.field);
  const tags = loadTags();
  return (
    <Link className="disease-card" href={`/diseases/${disease.slug}/`} style={{ ["--accent" as string]: field?.accent || "#D6CDEA" }}>
      <span className="dc-body">
        <span className="dc-title">{disease.title}</span>
        {disease.synonyms.length ? <span className="dc-syn">{disease.synonyms.join(", ")}</span> : disease.summary ? <span className="dc-syn">{disease.summary}</span> : null}
        {disease.tags.length ? (
          <span className="dc-tags">
            {disease.tags.map((tag) => (
              <span key={tag} className="badge badge-tag">
                {tagLabel(tag, tags)}
              </span>
            ))}
          </span>
        ) : null}
      </span>
      <span aria-hidden="true">→</span>
    </Link>
  );
}
