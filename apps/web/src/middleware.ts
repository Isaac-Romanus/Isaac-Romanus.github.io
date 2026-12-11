import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_PREFIXES = ["/login", "/recover", "/api/health", "/api/auth/login", "/api/auth/recover", "/api/auth/session"];

function isPublic(pathname: string): boolean {
  if (pathname.startsWith("/_next/")) return true;
  if (pathname === "/favicon.ico" || pathname === "/icon.svg") return true;
  return PUBLIC_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`) || pathname === `${prefix}/`);
}

async function sessionIsValid(request: NextRequest, token: string): Promise<boolean> {
  try {
    const response = await fetch(new URL("/api/auth/session/", request.nextUrl.origin), {
      headers: { cookie: `pn_session=${token}` },
      cache: "no-store",
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isPublic(pathname) || pathname.startsWith("/login") || pathname.startsWith("/recover")) {
    return NextResponse.next();
  }
  const token = request.cookies.get("pn_session")?.value;
  if (token && (await sessionIsValid(request, token))) return NextResponse.next();
  if (pathname.startsWith("/api/") || pathname.startsWith("/assets/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const login = new URL("/login/", request.url);
  login.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
