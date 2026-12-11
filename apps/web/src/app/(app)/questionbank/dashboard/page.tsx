import { DashboardView } from "@/components/DashboardView";

export default function DashboardPage() {
  return (
    <>
      <section className="qb-hero">
        <div className="wrap">
          <h1>Progress dashboard</h1>
          <p className="field-desc">Stats for the signed-in account, including questions that are still wrong.</p>
        </div>
      </section>
      <section className="section wrap">
        <DashboardView />
      </section>
    </>
  );
}
