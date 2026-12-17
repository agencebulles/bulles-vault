/**
 * Journal d'audit JSONL des restaurations (hors dépôt, sous `<out-dir>/audit.jsonl` par défaut).
 */
import fs from 'node:fs';
import path from 'node:path';

export interface RestoreAuditRecord {
  timestamp: string;
  project: string;
  tier: string;
  date: string | null;
  apply: boolean;
  restoreDir: string;
  entries: string[];
}

/** Ajoute une ligne JSON au journal d'audit (crée le dossier parent si besoin). */
export function appendAuditLog(logPath: string, record: RestoreAuditRecord): string {
  const resolved = path.resolve(logPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.appendFileSync(resolved, `${JSON.stringify(record)}\n`, 'utf8');
  return resolved;
}
