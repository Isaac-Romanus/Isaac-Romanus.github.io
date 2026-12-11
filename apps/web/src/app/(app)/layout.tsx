import { redirect } from "next/navigation";
import { currentUser } from "@/lib/request-auth";
import { SiteHeader } from "@/components/SiteHeader";
import { ImageViewer } from "@/components/ImageViewer";
import { ensureOwner } from "@/lib/auth";
import { getDb } from "@/db/client";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  try {
    getDb();
    await ensureOwner();
  } catch {
    redirect("/login/");
  }
  const user = await currentUser();
  if (!user) redirect("/login/");
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" className="site-main" tabIndex={-1}>
        {children}
      </main>
      <footer className="site-footer">
        <div className="wrap">
          <p>Pathology Notebook · a personal study notebook.</p>
          <p className="muted small">Content is for educational use only and is not a diagnostic reference.</p>
        </div>
      </footer>
      <ImageViewer />
    </>
  );
}
