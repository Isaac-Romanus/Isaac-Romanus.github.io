import { AddQuestionForm } from "@/components/AddQuestionForm";

export default function AddPage() {
  return (
    <>
      <section className="qb-hero">
        <div className="wrap">
          <h1>Add custom question</h1>
          <p className="field-desc">Save a question to your account. Uploaded images stay private to you.</p>
        </div>
      </section>
      <section className="section wrap">
        <AddQuestionForm />
      </section>
    </>
  );
}
