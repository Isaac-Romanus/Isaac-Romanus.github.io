export function assertSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const originUrl = new URL(origin);
    const requestUrl = new URL(request.url);
    const forwardedHost = request.headers.get("x-forwarded-host") || request.headers.get("host");
    const forwardedProto = request.headers.get("x-forwarded-proto");
    if (forwardedHost && originUrl.host === forwardedHost) {
      if (!forwardedProto || originUrl.protocol === `${forwardedProto}:`) return true;
    }
    return originUrl.host === requestUrl.host;
  } catch {
    return false;
  }
}
