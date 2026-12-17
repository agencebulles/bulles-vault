/**
 * Erreurs CLI typées avec code de sortie standardisé :
 * 1 = erreur d'exécution, 2 = usage, 3 = échec de vérification.
 */
export class CliError extends Error {
  constructor(
    message: string,
    readonly exitCode = 1,
    readonly hint?: string
  ) {
    super(message);
    this.name = 'CliError';
  }
}

export class UsageError extends CliError {
  constructor(message: string, hint?: string) {
    super(message, 2, hint);
    this.name = 'UsageError';
  }
}
