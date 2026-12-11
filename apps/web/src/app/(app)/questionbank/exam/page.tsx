import { ExamForm } from "@/components/ExamForm";

export default function ExamPage() {
  return (
    <>
      <section className="qb-hero">
        <div className="wrap">
          <h1>Exam mode</h1>
          <p className="field-desc">Timed or untimed exam with no feedback until you finish. Questions with incomplete explanations are skipped.</p>
        </div>
      </section>
      <section className="section wrap">
        <ExamForm />
      </section>
    </>
  );
}
