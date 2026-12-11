import Link from "next/link";
import { notFound } from "next/navigation";
import { fieldForSlug, getDisease, loadDiseases, loadTags, renderDiseaseHtml, tagLabel } from "@/lib/notebook";
import { DiseaseCard } from "@/components/DiseaseCard";
import { DiseaseToc } from "@/components/DiseaseToc";
import { relatedQuestions } from "@/lib/questions";
import { getDb } from "@/db/client";

export default async function DiseasePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const disease = getDisease(slug);
  if (!disease) notFound();
  getDb();
  const field = fieldForSlug(disease.field);
  const tags = loadTags();
  const siblings = loadDiseases()
    .filter((item) => item.field === disease.field)
    .sort((a, b) => a.title.localeCompare(b.title));
  const index = siblings.findIndex((item) => item.slug === disease.slug);
  const prev = index > 0 ? siblings[index - 1] : null;
  const next = index >= 0 && index < siblings.length - 1 ? siblings[index + 1] : null;
  const related = pickRelated(disease.slug, disease.field, disease.tags, siblings);
  let questions: Array<{ id: string; stem: string; sid: number | null }> = [];
  try {
    questions = relatedQuestions(disease.slug);
  } catch {
    questions = [];
  }
  const gallery = disease.images.length ? (
    <section className="gallery-block" id="histology" data-toc-label="Histology">
      <h2>Histology</h2>
      <div className={`gallery${disease.images.length === 1 ? " gallery-single" : ""}`}>
        {disease.images.map((image) => (
          <figure key={image.src} className="figure">
            <button type="button" className="figure-zoom" data-full={image.src} aria-label={`Open image${image.caption ? `: ${image.caption}` : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.src} alt={image.alt || image.caption || "Histology image"} />
            </button>
            <figcaption>
              {image.caption ? <span className="fig-caption">{image.caption}</span> : null}
              <span className="fig-meta">
                {image.stain ? <span>{image.stain}</span> : null}
                {image.stain && image.magnification ? " · " : null}
                {image.magnification ? <span>{image.magnification}</span> : null}
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  ) : null;
  const galleryAfter = disease.galleryPosition === "after";

  return (
    <article className="disease" style={{ ["--accent" as string]: field?.accent || "#D6CDEA" }}>
      <header className="disease-header">
        <div className="wrap">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link href="/">Home</Link> <span>/</span>
            {field ? (
              <>
                <Link href={`/fields/${field.slug}/`}>{field.name}</Link> <span>/</span>
              </>
            ) : null}
            <span>{disease.title}</span>
          </nav>
          <h1>{disease.title}</h1>
          {disease.synonyms.length ? <p className="synonyms">Synonyms: {disease.synonyms.join(", ")}</p> : null}
          <div className="badges">
            {field ? (
              <Link className="badge" href={`/fields/${field.slug}/`}>
                {field.name}
              </Link>
            ) : null}{" "}
            {disease.tags.map((tag) => (
              <Link key={tag} className="badge badge-tag" href={`/tags/#${tag}`}>
                {tagLabel(tag, tags)}
              </Link>
            ))}
          </div>
        </div>
      </header>
      <div className="wrap disease-layout">
        <div className="disease-main">
          {disease.quickFacts.length ? (
            <aside className="quick-facts" id="quick-facts" data-toc-label="Quick facts">
              <h2>Quick facts</h2>
              <dl>
                {disease.quickFacts.map((fact) => (
                  <div className="qf-row" key={fact.label}>
                    <dt>{fact.label}</dt>
                    <dd>{fact.value}</dd>
                  </div>
                ))}
              </dl>
            </aside>
          ) : null}
          {!galleryAfter ? gallery : null}
          <div className="prose disease-body" dangerouslySetInnerHTML={{ __html: renderDiseaseHtml(disease) }} />
          {galleryAfter ? gallery : null}
          {(prev || next) && (
            <nav className="disease-pager" aria-label="Nearby entries in this field">
              {prev ? (
                <Link className="pager-link" href={`/diseases/${prev.slug}/`}>
                  <span className="pager-label">Previous</span>
                  <span>{prev.title}</span>
                </Link>
              ) : (
                <span />
              )}
              {next ? (
                <Link className="pager-link" href={`/diseases/${next.slug}/`}>
                  <span className="pager-label">Next</span>
                  <span>{next.title}</span>
                </Link>
              ) : null}
            </nav>
          )}
          {related.length ? (
            <section>
              <h2>Related in {field?.name || "this field"}</h2>
              <div className="disease-list">
                {related.map((item) => (
                  <DiseaseCard key={item.slug} disease={item} />
                ))}
              </div>
            </section>
          ) : null}
          <section>
            <h2>Related questions</h2>
            {questions.length === 0 ? (
              <p className="muted">No linked questions yet for this entry.</p>
            ) : (
              <div className="disease-list">
                {questions.map((question) => (
                  <Link key={question.id} className="disease-card" href={`/questionbank/quiz/?mode=practice&sid=${question.sid}&qid=${encodeURIComponent(question.id)}`}>
                    <span>{question.stem.length > 120 ? `${question.stem.slice(0, 117)}…` : question.stem}</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
        <DiseaseToc />
      </div>
    </article>
  );
}

function pickRelated(slug: string, field: string, tags: string[], siblings: ReturnType<typeof loadDiseases>) {
  const peers = siblings.filter((item) => item.slug !== slug && item.field === field);
  const chosen: typeof peers = [];
  for (const peer of peers) {
    if (chosen.length >= 4) break;
    const shared = peer.tags.some((tag) => tags.map((item) => item.toLowerCase()).includes(tag.toLowerCase()));
    if (shared) chosen.push(peer);
  }
  for (const peer of peers) {
    if (chosen.length >= 4) break;
    if (!chosen.some((item) => item.slug === peer.slug)) chosen.push(peer);
  }
  return chosen;
}
