// JSON export/import. Mandatory because all data lives on the device.
import type { TrackerDB } from "./db";

export const BACKUP_FORMAT = "calisthenics-tracker-backup";
export const BACKUP_VERSION = 1;

const TABLES = ["skills", "entries", "overrides", "habitLogs", "body", "templates", "gates", "habits", "kv"] as const;
type TableName = (typeof TABLES)[number];

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  data: Record<TableName, unknown[]>;
}

export async function exportData(d: TrackerDB): Promise<Backup> {
  const data = {} as Record<TableName, unknown[]>;
  for (const t of TABLES) data[t] = await d.table(t).toArray();
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data };
}

export function validateBackup(raw: unknown): Backup {
  const b = raw as Backup;
  if (!b || b.format !== BACKUP_FORMAT) throw new Error("This file is not a Calisthenics Tracker backup.");
  if (typeof b.version !== "number" || b.version > BACKUP_VERSION) throw new Error("This backup was made by a newer version of the app.");
  for (const t of TABLES) if (!Array.isArray(b.data?.[t])) throw new Error(`Backup is missing "${t}".`);
  if (!b.data.kv.some((r) => (r as { key?: string }).key === "settings")) throw new Error("Backup has no settings.");
  return b;
}

/** Replaces everything on this device with the backup's contents. */
export async function importData(d: TrackerDB, raw: unknown): Promise<void> {
  const b = validateBackup(raw);
  await d.transaction("rw", d.tables, async () => {
    for (const t of TABLES) {
      await d.table(t).clear();
      await d.table(t).bulkAdd(b.data[t]);
    }
  });
}
