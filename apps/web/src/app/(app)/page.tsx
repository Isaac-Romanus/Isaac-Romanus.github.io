import Link from "next/link";
import { loadDiseases, loadFields } from "@/lib/notebook";
import { DiseaseCard } from "@/components/DiseaseCard";

export default function HomePage() {
  const fields = loadFields();
  const diseases = loadDiseases();
  const recent = [...diseases].sort((a, b) => String(b.updated || "").localeCompare(String(a.updated || ""))).slice(0, 5);
  return (
    <>
      <section className="hero">
        <div className="wrap">
          <p className="eyebrow">A resident&apos;s notebook of surgical & anatomic pathology</p>
          <h1 className="hero-title">Pathology Notebook</h1>
          <p className="hero-intro">
            A calm, searchable place for high-yield surgical and anatomic pathology notes, organized by subspecialty and illustrated with histology images.
          </p>
          <div className="hero-actions">
            <Link className="btn btn-primary" href="/diseases/">
              Browse all entries
            </Link>
            <a className="btn btn-ghost" href="#fields">
              Jump to fields
            </a>
          </div>
        </div>
      </section>
      <section id="fields" className="section wrap">
        <div className="section-head">
          <h2>Pathology fields</h2>
          <p className="muted">
            {diseases.length} entries across {fields.length} subspecialties.
          </p>
        </div>
        <div className="card-grid">
          {fields.map((field) => {
            const count = diseases.filter((disease) => disease.field === field.slug).length;
            return (
              <Link key={field.slug} className="field-card" href={`/fields/${field.slug}/`} style={{ ["--accent" as string]: field.accent }}>
                <span aria-hidden="true">{field.icon}</span>
                <h2 className="field-name">{field.name}</h2>
                <p className="field-desc">{field.description}</p>
                <p className="muted small">{count} {count === 1 ? "entry" : "entries"}</p>
              </Link>
            );
          })}
        </div>
      </section>
      <section className="section wrap">
        <div className="section-head">
          <h2>Recent entries</h2>
        </div>
        <div className="disease-list">
          {recent.map((disease) => (
            <DiseaseCard key={disease.slug} disease={disease} />
          ))}
        </div>
      </section>
    </>
  );
}
