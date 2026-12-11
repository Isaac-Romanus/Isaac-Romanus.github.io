import { notFound } from "next/navigation";
import Link from "next/link";
import { fieldForSlug, loadDiseases, loadTags, tagLabel } from "@/lib/notebook";
import { DiseaseCard } from "@/components/DiseaseCard";
import { TagFilter } from "@/components/TagFilter";
import { sidForField } from "@/lib/banks";

export default async function FieldPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const field = fieldForSlug(slug);
  if (!field) notFound();
  const tags = loadTags();
  const items = loadDiseases()
    .filter((disease) => disease.field === slug)
    .sort((a, b) => a.title.localeCompare(b.title));
  const tagKeys = Array.from(new Set(items.flatMap((disease) => disease.tags.map((tag) => tag.trim().toLowerCase())))).sort();
  const sid = sidForField(slug);

  return (
    <>
      <section className="field-header" style={{ ["--accent" as string]: field.accent }}>
        <div className="wrap">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link href="/">Home</Link> <span>/</span> <span>{field.name}</span>
          </nav>
          <h1>
            <span aria-hidden="true">{field.icon} </span>
            {field.name}
          </h1>
          <p className="field-desc">{field.description}</p>
          <p className="muted">
            {items.length} {items.length === 1 ? "entry" : "entries"}
          </p>
        </div>
      </section>
      <section className="section wrap">
        {items.length === 0 ? (
          <p className="empty-state">No entries yet in this field.</p>
        ) : (
          <TagFilter tags={tagKeys.map((key) => ({ key, label: tagLabel(key, tags) }))}>
            <div className="disease-list">
              {items.map((disease) => (
                <div key={disease.slug} data-tags={disease.tags.map((tag) => tag.trim().toLowerCase()).join(" ")}>
                  <DiseaseCard disease={disease} />
                </div>
              ))}
            </div>
          </TagFilter>
        )}
        {sid ? (
          <section className="section">
            <h2>Practice questions</h2>
            <p className="muted">Board-style questions for this field from the local question bank.</p>
            <div className="qb-card-actions">
              <Link className="btn btn-primary btn-sm" href={`/questionbank/quiz/?mode=practice&sid=${sid}&field=${slug}`}>
                Practice all
              </Link>
              <Link className="btn btn-secondary btn-sm" href={`/questionbank/quiz/?mode=review&sid=${sid}`}>
                Review wrong
              </Link>
              <Link className="btn btn-secondary btn-sm" href={`/questionbank/quiz/?mode=leitner&sid=${sid}`}>
                Leitner
              </Link>
              <Link className="btn btn-secondary btn-sm" href="/questionbank/">
                Question bank home
              </Link>
            </div>
          </section>
        ) : null}
      </section>
    </>
  );
}
