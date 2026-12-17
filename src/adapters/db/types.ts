/**
 * Contrat unique pour les adaptateurs de bases de données (`DatabaseAdapter`).
 */

export interface DumpResult {
  filePath: string;
  tables?: number;
  rows?: number;
  sizeBytes: number;
}

export interface VerifyResult {
  ok: boolean;
  tables?: number;
  rows?: number;
  details: string;
}

export interface RestoreOptions {
  /** URL de destination (ou chemin fichier). */
  targetUrl: string;
  /** Jeton d'authentification si requis (ex. Turso). */
  authToken?: string;
  /** Hôte confirmé pour les restaurations distantes (`--confirm-host`). */
  confirmHost?: string;
}

export interface DatabaseAdapter {
  readonly driver: string;
  readonly extension: string;
  exportDump(outPath: string): Promise<DumpResult>;
  verifyDump(filePath: string): Promise<VerifyResult>;
  restoreDump(filePath: string, opts: RestoreOptions): Promise<void>;
}
