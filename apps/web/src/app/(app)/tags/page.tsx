import { loadDiseases, loadTags } from "@/lib/notebook";
import { DiseaseCard } from "@/components/DiseaseCard";

export default function TagsPage() {
  const tags = loadTags();
  const diseases = loadDiseases();
  const groups = tags
    .map((tag) => ({
      tag,
      matches: diseases
        .filter((disease) =>
          disease.tags.some((value) => {
            const normalized = value.trim().toLowerCase();
            return normalized === tag.slug.toLowerCase() || normalized === tag.name.toLowerCase();
          }),
        )
        .sort((a, b) => a.title.localeCompare(b.title)),
    }))
    .filter((group) => group.matches.length > 0);

  return (
    <>
      <section className="field-header">
        <div className="wrap">
          <h1>Tags</h1>
          <p className="field-desc">Browse entries by controlled vocabulary tags.</p>
        </div>
      </section>
      <section className="section wrap">
        {groups.length === 0 ? <p className="empty-state">No tagged entries yet.</p> : null}
        {groups.map((group) => (
          <section key={group.tag.slug} className="tag-group" id={group.tag.slug}>
            <h2>{group.tag.name}</h2>
            {group.tag.description ? <p className="muted">{group.tag.description}</p> : null}
            <div className="disease-list">
              {group.matches.map((disease) => (
                <DiseaseCard key={disease.slug} disease={disease} />
              ))}
            </div>
          </section>
        ))}
      </section>
    </>
  );
}
