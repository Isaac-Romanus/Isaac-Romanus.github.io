import { MixedForm } from "@/components/MixedForm";

export default function MixedPage() {
  return (
    <>
      <section className="qb-hero">
        <div className="wrap">
          <h1>Mixed subspecialty quiz</h1>
          <p className="field-desc">Pick two or more subspecialties and how many questions to draw from the combined list.</p>
        </div>
      </section>
      <section className="section wrap">
        <MixedForm />
      </section>
    </>
  );
}
