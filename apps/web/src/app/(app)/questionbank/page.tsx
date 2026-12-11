import Link from "next/link";
import { SUBSPECIALTIES, SID_TO_SLUG } from "@/lib/banks";
import { bankCounts } from "@/lib/questions";
import { getDb } from "@/db/client";
import { loadFields } from "@/lib/notebook";

export default function QuestionBankPage() {
  getDb();
  const counts = bankCounts();
  const fields = loadFields();
  return (
    <>
      <section className="qb-hero">
        <div className="wrap">
          <h1>Question bank</h1>
          <p className="field-desc">
            Practice board-style questions. Progress is saved to your signed-in account. Question content from PathologyOutlines is shown for personal study, with attribution.
          </p>
          <div className="qb-hero-actions">
            <Link className="btn btn-primary" href="/questionbank/dashboard/">Dashboard</Link>
            <Link className="btn btn-secondary" href="/questionbank/mixed/">Mixed quiz</Link>
            <Link className="btn btn-secondary" href="/questionbank/exam/">Exam mode</Link>
            <Link className="btn btn-secondary" href="/questionbank/quiz/?mode=flagged">Flagged</Link>
            <Link className="btn btn-secondary" href="/questionbank/add/">Add question</Link>
            <Link className="btn btn-secondary" href="/questionbank/review/">Still wrong</Link>
          </div>
        </div>
      </section>
      <section className="section wrap">
        <div className="card-grid">
          {SUBSPECIALTIES.map((sub) => {
            const slug = SID_TO_SLUG[String(sub.sid)];
            const count = slug ? counts[slug] || 0 : 0;
            const field = fields.find((item) => item.slug === sub.fields[0]);
            return (
              <article key={sub.sid} className="field-card qb-sub-card" style={{ ["--accent" as string]: field?.accent || "#D6CDEA" }}>
                <span aria-hidden="true">{field?.icon || "📚"}</span>
                <h2 className="field-name">{sub.name}</h2>
                <p className="field-count">{count ? `${count} imported` : "No local bank yet"}</p>
                {slug ? (
                  <div className="qb-card-actions">
                    <Link className="btn btn-primary btn-sm" href={`/questionbank/quiz/?mode=practice&sid=${sub.sid}`}>Practice</Link>
                    <Link className="btn btn-secondary btn-sm" href={`/questionbank/quiz/?mode=review&sid=${sub.sid}`}>Review wrong</Link>
                    <Link className="btn btn-secondary btn-sm" href={`/questionbank/quiz/?mode=unanswered&sid=${sub.sid}`}>Unanswered</Link>
                    <Link className="btn btn-secondary btn-sm" href={`/questionbank/quiz/?mode=leitner&sid=${sub.sid}`}>Leitner</Link>
                    <Link className="btn btn-secondary btn-sm" href={`/questionbank/quiz/?mode=tag&sid=${sub.sid}`}>Tag quiz</Link>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}
