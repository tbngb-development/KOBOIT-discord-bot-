/**
 * Deployment environments that may label a notification.
 * Values are intentionally fixed: the label is rendered into Discord text, so
 * only known strings ever reach an embed.
 */
export const ENVIRONMENTS = [
  "local-dev",
  "development",
  "staging",
  "production",
] as const;

export type KooiEnvironment = (typeof ENVIRONMENTS)[number];

export function isKooiEnvironment(value: unknown): value is KooiEnvironment {
  return (
    typeof value === "string" &&
    (ENVIRONMENTS as readonly string[]).includes(value)
  );
}

/**
 * Maps an arbitrary envelope value onto a known environment.
 *
 * Unknown or missing values fall back to the service's configured environment
 * instead of failing: the backend outbox relay has no dead-letter path, so a
 * strict rejection here would retry the same row forever.
 */
export function normalizeEnvironment(
  value: unknown,
  fallback: KooiEnvironment,
): KooiEnvironment {
  return isKooiEnvironment(value) ? value : fallback;
}

/** Discord-facing label, e.g. `staging` -> `STAGING`. */
export function environmentLabel(environment: KooiEnvironment): string {
  return environment.toUpperCase();
}
