// Pancing Senja — make.fun entrypoint.
//
// Copies game/ and screenshots/ from this repository into /output and
// writes dossier.json there, built by the official make.fun vendor
// library from what was just copied. The grader runs this file with
// the repository read-only and only /output writable, so sources
// resolve from this script's own directory, never the working
// directory. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for
// /output so the entry can be checked locally.
import { chmodSync, cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const rootDir = dirname(fileURLToPath(import.meta.url));

mkdirSync(outDir, { recursive: true });
// Clear only the entries inside the output directory; the directory
// itself belongs to the grader and must never be removed.
for (const entry of readdirSync(outDir)) {
  rmSync(join(outDir, entry), { recursive: true, force: true });
}
cpSync(join(rootDir, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(rootDir, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

// The dossier is built from the output AFTER the copy, so the file
// the scorer grades is byte-identical to what this program writes.
const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
const dossierPath = join(outDir, 'dossier.json');
writeFileSync(dossierPath, dossier);
chmodSync(dossierPath, 0o644);
console.log(`wrote dossier.json (${dossier.length} bytes) to ${outDir}`);
