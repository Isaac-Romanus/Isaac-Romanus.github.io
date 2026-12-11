import Link from "next/link";
import { SearchBox } from "@/components/SearchBox";
import { LogoutButton } from "@/components/LogoutButton";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="wrap header-inner">
        <Link className="brand" href="/" aria-label="Pathology Notebook">
          <span aria-hidden="true">🔬</span>
          <span>Pathology Notebook</span>
        </Link>
        <div className="header-search-slot">
          <SearchBox />
        </div>
        <nav className="site-nav" aria-label="Primary">
          <Link href="/">Home</Link>
          <Link href="/#fields">Fields</Link>
          <Link href="/diseases/">A–Z</Link>
          <Link href="/tags/">Tags</Link>
          <Link href="/questionbank/">Question bank</Link>
          <Link href="/about/">About</Link>
          <Link href="/account/">Account</Link>
          <LogoutButton />
        </nav>
      </div>
    </header>
  );
}
