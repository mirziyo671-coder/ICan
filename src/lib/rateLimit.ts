/**
 * Client-side submission cooldown helper to reduce accidental double-submits
 * and basic abuse. Always pair with server-side Firestore Rules / App Check.
 */

const COOLDOWN_PREFIX = 'ican_rl_';

export function checkRateLimit(actionKey: string, cooldownMs: number): {
  allowed: boolean;
  waitSeconds: number;
} {
  try {
    const raw = window.localStorage.getItem(COOLDOWN_PREFIX + actionKey);
    const last = raw ? Number(raw) : 0;
    const elapsed = Date.now() - last;
    if (last > 0 && elapsed < cooldownMs) {
      return {
        allowed: false,
        waitSeconds: Math.max(1, Math.ceil((cooldownMs - elapsed) / 1000)),
      };
    }
  } catch {
    // ignore storage restrictions
  }
  return { allowed: true, waitSeconds: 0 };
}

export function markRateLimit(actionKey: string): void {
  try {
    window.localStorage.setItem(COOLDOWN_PREFIX + actionKey, String(Date.now()));
  } catch {
    // ignore storage restrictions
  }
}
