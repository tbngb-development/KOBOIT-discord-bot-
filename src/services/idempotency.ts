export interface IdempotencyGuard {
  /** Marks the id as seen and returns true if it was already present. */
  isDuplicate(eventId: string): boolean;
}

/**
 * Process-local dedupe. No Redis/database persistence by design; deterministic
 * event IDs from KOOI plus the Phase 5 outbox provide durability later.
 */
export function createInMemoryIdempotencyGuard(
  ttlMs: number,
  now: () => number = Date.now,
): IdempotencyGuard {
  const seen = new Map<string, number>();

  return {
    isDuplicate(eventId: string): boolean {
      const current = now();

      for (const [id, expiresAt] of seen) {
        if (expiresAt <= current) seen.delete(id);
      }

      if (seen.has(eventId)) return true;

      seen.set(eventId, current + ttlMs);
      return false;
    },
  };
}
