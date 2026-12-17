/**
 * Contrat abstrait pour tout stockage objet compatible S3.
 */

export interface StoredObject {
  key: string;
  size: number;
  lastModified?: Date;
}

export interface StorageAdapter {
  putObject(key: string, body: Buffer): Promise<void>;
  getObject(key: string): Promise<Buffer>;
  listObjects(prefix: string): Promise<StoredObject[]>;
  deleteObject(key: string): Promise<void>;
  /** Copie serveur-side d'un objet vers une nouvelle clé (même bucket). */
  copyObject(sourceKey: string, destKey: string): Promise<void>;
  /** Téléverse un fichier en streaming (multipart au-delà du seuil). */
  uploadFile(key: string, filePath: string): Promise<void>;
  /** Télécharge un objet directement dans un fichier (sans buffer complet en mémoire). */
  downloadToFile(key: string, filePath: string): Promise<void>;
}
