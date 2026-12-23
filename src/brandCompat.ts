import { existsSync } from "node:fs";
import { join } from "node:path";

/**
 * Resolve a CVSTHRA_* environment variable with deterministic fallback to legacy ORP_*.
 * Precedence: CVSTHRA_* > ORP_*. Logs a secret-safe warning when both are set and differ.
 */
export function resolveCompatEnv(
  env: Record<string, string | undefined>,
  newKey: string,
  oldKey: string,
  warn: (msg: string) => void = console.warn,
): string | undefined {
  const newVal = env[newKey];
  const oldVal = env[oldKey];
  const hasNew = newVal !== undefined && newVal !== "";
  const hasOld = oldVal !== undefined && oldVal !== "";

  if (hasNew && hasOld && newVal !== oldVal) {
    warn(`[cvsthra] Conflicting env vars ${newKey} and legacy ${oldKey} are both set; using ${newKey}.`);
  }
  if (hasNew) return newVal;
  if (hasOld) return oldVal;
  return undefined;
}

/** Extract session token from Cookie header with precedence cvsthra_session > orp_session. */
export function extractSessionCookie(cookieHeader: string): string | null {
  const newMatch = /(?:^|;\s*)cvsthra_session=([^;]+)/.exec(cookieHeader);
  if (newMatch?.[1]) return decodeURIComponent(newMatch[1]);
  const oldMatch = /(?:^|;\s*)orp_session=([^;]+)/.exec(cookieHeader);
  if (oldMatch?.[1]) return decodeURIComponent(oldMatch[1]);
  return null;
}

/** Return true if Cookie header contains either cvsthra_session or legacy orp_session. */
export function hasSessionCookie(cookieHeader: string): boolean {
  return /(?:^|;\s*)(?:cvsthra_session|orp_session)=/.test(cookieHeader);
}

/**
 * Resolve CLI config directory, preserving existing ~/.config/orp-cloud installations
 * so saved credentials and settings are never orphaned.
 */
export function resolveCloudConfigDir(
  env: Record<string, string | undefined>,
  homeDir: string,
): string {
  const explicit = resolveCompatEnv(env, "CVSTHRA_CLOUD_CONFIG_DIR", "ORP_CLOUD_CONFIG_DIR");
  if (explicit) return explicit;
  const newDir = join(homeDir, ".config", "cvsthra-cloud");
  const legacyDir = join(homeDir, ".config", "orp-cloud");
  if (!existsSync(newDir) && existsSync(legacyDir)) {
    return legacyDir;
  }
  return newDir;
}
