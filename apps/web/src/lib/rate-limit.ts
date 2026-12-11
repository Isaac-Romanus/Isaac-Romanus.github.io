type Bucket = { count: number; resetAt: number };

const loginBuckets = new Map<string, Bucket>();
const recoveryBuckets = new Map<string, Bucket>();
const submitBuckets = new Map<string, Bucket>();

function hit(map: Map<string, Bucket>, key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const current = map.get(key);
  if (!current || current.resetAt <= now) {
    map.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

export function allowLoginAttempt(ip: string): boolean {
  return hit(loginBuckets, ip || "unknown", 20, 15 * 60 * 1000);
}

export function allowRecoveryAttempt(key: string): boolean {
  return hit(recoveryBuckets, key || "unknown", 10, 15 * 60 * 1000);
}

export function allowQuizSubmit(userId: string): boolean {
  return hit(submitBuckets, userId, 240, 60 * 1000);
}

export function resetRateLimits(): void {
  loginBuckets.clear();
  recoveryBuckets.clear();
  submitBuckets.clear();
}
