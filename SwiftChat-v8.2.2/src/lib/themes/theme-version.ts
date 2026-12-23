/**
 * Theme versions and changelog (Theme editor → General).
 *
 * A theme carries a semver `version` and a newest-first `changelog`. Saving
 * with release notes bumps the version and records an entry; saving without
 * notes keeps the version, so small edits don't flood the history.
 */
import { z } from "zod";

export type VersionBump = "patch" | "minor" | "major";

export type ChangelogEntry = {
  version: string;
  /** ISO timestamp of the save that released this version. */
  date: string;
  /** What changed; null for the entry written when the theme was created. */
  notes: string | null;
};

export const INITIAL_THEME_VERSION = "1.0.0";
/** Oldest entries beyond this are dropped so the row stays small. */
export const MAX_CHANGELOG_ENTRIES = 50;
export const MAX_RELEASE_NOTES = 500;

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;

export const isSemver = (value: unknown): value is string =>
  typeof value === "string" && SEMVER.test(value.trim());

/** A release: bump the current version, or set an exact one ("custom"). */
export type ReleaseKind = VersionBump | "custom";

export const ReleaseSchema = z
  .object({
    bump: z.enum(["patch", "minor", "major", "custom"]),
    /** Exact x.y.z, required for "custom". */
    version: z.string().trim().optional().nullable(),
    notes: z.string().trim().min(1).max(MAX_RELEASE_NOTES),
  })
  .refine((r) => r.bump !== "custom" || isSemver(r.version), {
    message: "Version must look like 1.2.3",
    path: ["version"],
  });

/** The version a release produces from the current one. */
export function releaseVersion(
  current: unknown,
  release: { bump: ReleaseKind; version?: string | null },
): string {
  return release.bump === "custom" && isSemver(release.version)
    ? release.version.trim()
    : bumpVersion(current, release.bump === "custom" ? "patch" : release.bump);
}

/** A valid x.y.z version, or the initial version for anything else. */
export function normalizeVersion(value: unknown): string {
  return typeof value === "string" && SEMVER.test(value.trim())
    ? value.trim()
    : INITIAL_THEME_VERSION;
}

export function bumpVersion(current: unknown, bump: VersionBump): string {
  const [, a, b, c] = SEMVER.exec(normalizeVersion(current))!;
  const [major, minor, patch] = [Number(a), Number(b), Number(c)];
  if (bump === "major") return `${major + 1}.0.0`;
  if (bump === "minor") return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

/** Keep only well-formed entries, newest first (as stored). */
export function normalizeChangelog(value: unknown): ChangelogEntry[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (e): e is ChangelogEntry =>
        !!e &&
        typeof e === "object" &&
        typeof (e as ChangelogEntry).version === "string" &&
        typeof (e as ChangelogEntry).date === "string",
    )
    .map((e) => ({
      version: e.version,
      date: e.date,
      notes: typeof e.notes === "string" && e.notes.trim() ? e.notes : null,
    }));
}

/** Prepend a new entry and cap the history length. */
export function addChangelogEntry(changelog: unknown, entry: ChangelogEntry): ChangelogEntry[] {
  return [entry, ...normalizeChangelog(changelog)].slice(0, MAX_CHANGELOG_ENTRIES);
}
