/**
 * Backup engine capabilities.
 *
 * Creating, verifying, downloading and scheduling backups are real
 * (engine.server.ts): a gzip JSON snapshot of the workspace is written to the
 * private `workspace-backups` bucket and verified by re-reading the file.
 *
 * Restoring is real too, into the backup's own workspace: a preview counts what
 * would change, a safety backup is taken first, and the restore runs in one
 * database transaction. It re-creates deleted records and can undo changes; it
 * never deletes records created after the backup. Restoring into another
 * workspace or a new deployment isn't supported (users, channel credentials and
 * files aren't in the backup).
 */
export const BACKUP_ENGINE = {
  available: true as boolean,
  reason: "",
};

export const BACKUP_RESTORE = {
  available: true as boolean,
  reason: "",
};

export function requireBackupEngine(action: string): void {
  if (!BACKUP_ENGINE.available) {
    throw new Error(`${action} isn't available: ${BACKUP_ENGINE.reason}`);
  }
}

export function requireBackupRestore(action: string): void {
  if (!BACKUP_RESTORE.available) {
    throw new Error(`${action} isn't available: ${BACKUP_RESTORE.reason}`);
  }
}
