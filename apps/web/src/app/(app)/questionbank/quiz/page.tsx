import { QuizApp } from "@/components/QuizApp";

export default function QuizPage() {
  return (
    <section className="qb-quiz-wrap wrap">
      <nav className="crumbs">
        <a href="/questionbank/">Question bank</a> <span>/</span> <span>Quiz</span>
      </nav>
      <QuizApp />
    </section>
  );
}
