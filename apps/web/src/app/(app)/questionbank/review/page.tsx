import { currentUser } from "@/lib/request-auth";
import { stillWrong } from "@/lib/quiz";
import { WrongList } from "@/components/DashboardView";
import { redirect } from "next/navigation";

export default async function ReviewPage() {
  const user = await currentUser();
  if (!user) redirect("/login/");
  const rows = stillWrong(user.id);
  return (
    <section className="section wrap">
      <h1>Still-wrong questions</h1>
      <p className="muted">A later correct answer removes a question from this list.</p>
      <WrongList rows={rows} />
    </section>
  );
}
