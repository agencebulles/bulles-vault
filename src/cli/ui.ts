/**
 * Utilitaires d'interface terminal (couleurs, sélecteur ↑/↓, saisies).
 */
import readline from 'node:readline';

export const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  pink: '\x1b[38;5;198m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m'
};

export interface MenuOption<T = string> {
  label: string;
  hint?: string;
  value: T;
}

/** Désactive toutes les couleurs ANSI (--ci, --no-color, sortie non-TTY). */
export function disableColors(): void {
  for (const key of Object.keys(C) as Array<keyof typeof C>) {
    C[key] = '';
  }
}

/** Politique d'affichage par défaut : pas de couleur hors TTY ni si NO_COLOR est défini. */
export function applyColorPolicy(): void {
  if (!process.stdout.isTTY || process.env.NO_COLOR) {
    disableColors();
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} Mo`;
  if (bytes < 1024 ** 4) return `${(bytes / 1024 ** 3).toFixed(2)} Go`;
  return `${(bytes / 1024 ** 4).toFixed(2)} To`;
}

/** Sélecteur interactif navigable aux flèches ↑/↓ + Entrée (fallback numérique si non-TTY). */
export async function selectPrompt<T>(title: string, options: MenuOption<T>[]): Promise<T | null> {
  if (options.length === 0) return null;

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    console.log(`\n${C.bold}${title}${C.reset}`);
    for (let i = 0; i < options.length; i++) {
      const o = options[i];
      console.log(`  ${i + 1}. ${o.label}${o.hint ? ` (${o.hint})` : ''}`);
    }
    const ans = await new Promise<string>((res) => rl.question('Choix (numéro, q pour quitter) : ', res));
    rl.close();
    if (ans.trim().toLowerCase() === 'q') return null;
    const idx = Number.parseInt(ans.trim(), 10) - 1;
    return options[idx]?.value ?? null;
  }

  let index = 0;
  const render = (first = false) => {
    if (!first) {
      process.stdout.write(`\x1b[${options.length + 1}A`);
    }
    process.stdout.write(
      `\x1b[2K${C.bold}${C.pink}◆ ${title}${C.reset} ${C.dim}(↑/↓, Entrée, q pour retour)${C.reset}\n`
    );
    for (let i = 0; i < options.length; i++) {
      const opt = options[i];
      const active = i === index;
      const pointer = active ? `${C.pink}❯${C.reset}` : ' ';
      const label = active ? `${C.bold}${opt.label}${C.reset}` : opt.label;
      const hint = opt.hint ? ` ${C.dim}${opt.hint}${C.reset}` : '';
      process.stdout.write(`\x1b[2K  ${pointer} ${label}${hint}\n`);
    }
  };

  render(true);

  return new Promise<T | null>((resolve) => {
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();

    const cleanup = () => {
      stdin.removeListener('data', onData);
      stdin.setRawMode(Boolean(wasRaw));
      stdin.pause();
    };

    const onData = (buf: Buffer) => {
      const key = buf.toString('utf8');
      if (key === '\x03' || key === 'q' || key === 'Q' || key === '\x1b') {
        cleanup();
        resolve(null);
        return;
      }
      if (key === '\r' || key === '\n') {
        cleanup();
        resolve(options[index].value);
        return;
      }
      if (key === '\x1b[A' || key === 'k') {
        index = (index - 1 + options.length) % options.length;
        render(false);
      } else if (key === '\x1b[B' || key === 'j') {
        index = (index + 1) % options.length;
        render(false);
      }
    };

    stdin.on('data', onData);
  });
}

export async function askInput(question: string, defaultValue?: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const suffix = defaultValue ? ` ${C.dim}[${defaultValue}]${C.reset}` : '';
  const ans = await new Promise<string>((res) => rl.question(`${question}${suffix} : `, res));
  rl.close();
  const trimmed = ans.trim();
  return trimmed || defaultValue || '';
}
