import { cookies } from "next/headers";
import { SESSION_COOKIE, sessionUser, type SessionUser } from "@/lib/auth";
import { getDb } from "@/db/client";

export async function currentUser(): Promise<SessionUser | null> {
  try {
    getDb();
    const jar = await cookies();
    return sessionUser(jar.get(SESSION_COOKIE)?.value);
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) {
    const error = new Error("Unauthorized");
    (error as Error & { status: number }).status = 401;
    throw error;
  }
  return user;
}

export function unauthorized(): Response {
  return Response.json({ error: "Unauthorized" }, { status: 401 });
}
