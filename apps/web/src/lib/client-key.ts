/**
 * Choose a rate-limit key that a client cannot set by prefixing X-Forwarded-For.
 * Fly sets Fly-Client-IP. Otherwise use the last forwarded hop, which the nearest
 * proxy appends, rather than the first value supplied by the caller.
 */
export function clientKey(headers: Headers): string {
  const flyClient = headers.get("fly-client-ip")?.trim();
  if (flyClient) return flyClient;
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    if (hops.length) return hops[hops.length - 1] || "local";
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}
