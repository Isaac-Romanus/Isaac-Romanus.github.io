import { loadDiseases } from "@/lib/notebook";
import { DiseaseCard } from "@/components/DiseaseCard";

export default function DiseasesPage() {
  const diseases = loadDiseases().sort((a, b) => a.title.localeCompare(b.title));
  const groups = new Map<string, typeof diseases>();
  for (const disease of diseases) {
    const letter = disease.title.slice(0, 1).toUpperCase();
    const list = groups.get(letter) || [];
    list.push(disease);
    groups.set(letter, list);
  }
  return (
    <>
      <section className="field-header">
        <div className="wrap">
          <h1>All entries</h1>
          <p className="field-desc">Every note in the notebook, alphabetically. Press / to search.</p>
          <p className="muted">{diseases.length} entries</p>
        </div>
      </section>
      <section className="section wrap">
        <nav className="az-jump" aria-label="Jump to letter">
          {Array.from(groups.keys()).map((letter) => (
            <a key={letter} href={`#letter-${letter}`}>
              {letter}
            </a>
          ))}
        </nav>
        {Array.from(groups.entries()).map(([letter, items]) => (
          <section key={letter}>
            <h2 id={`letter-${letter}`}>{letter}</h2>
            <div className="disease-list">
              {items.map((disease) => (
                <DiseaseCard key={disease.slug} disease={disease} />
              ))}
            </div>
          </section>
        ))}
      </section>
    </>
  );
}
