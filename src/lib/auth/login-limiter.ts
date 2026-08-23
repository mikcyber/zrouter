type LockState = {
  failures: number;
  blockedUntil: number;
};

const MAX_FAILURES = 5;
const LOCK_SECONDS = 15 * 60;
const states = new Map<string, LockState>();

function cleanup(now: number): void {
  for (const [key, state] of states) {
    if (state.blockedUntil <= now && state.failures === 0) states.delete(key);
  }
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "local-client";
}

export function checkLoginLock(key: string): { locked: boolean; retryAfter: number } {
  const now = Date.now();
  cleanup(now);
  const state = states.get(key);
  if (!state || state.blockedUntil <= now) return { locked: false, retryAfter: 0 };
  return { locked: true, retryAfter: Math.ceil((state.blockedUntil - now) / 1000) };
}

export function recordLoginFailure(key: string): { locked: boolean; remaining: number; retryAfter: number } {
  const now = Date.now();
  const current = states.get(key);
  const state: LockState = current && current.blockedUntil <= now ? { failures: 0, blockedUntil: 0 } : current ?? { failures: 0, blockedUntil: 0 };
  state.failures += 1;
  if (state.failures >= MAX_FAILURES) state.blockedUntil = now + LOCK_SECONDS * 1000;
  states.set(key, state);
  const lock = checkLoginLock(key);
  return { locked: lock.locked, remaining: Math.max(0, MAX_FAILURES - state.failures), retryAfter: lock.retryAfter };
}

export function recordLoginSuccess(key: string): void {
  states.delete(key);
}
