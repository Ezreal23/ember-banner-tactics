// Ember Banner — hand-in program for make.fun.
// Copies game/ and screenshots/ into the output directory (the
// grader's /output, or MAKEFUN_OUTPUT_DIR when run locally) and
// writes dossier.json with the kit's buildDossier. The copy is a
// plain recursive walk in sorted order, so two runs over the same
// repository produce byte-identical output.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function copyTree(sourceDir: string, targetDir: string): number {
  let copied = 0;
  mkdirSync(targetDir, { recursive: true });
  const entries = readdirSync(sourceDir).sort();
  for (const entry of entries) {
    const sourcePath = join(sourceDir, entry);
    const targetPath = join(targetDir, entry);
    if (statSync(sourcePath).isDirectory()) {
      copied += copyTree(sourcePath, targetPath);
    } else {
      copyFileSync(sourcePath, targetPath);
      copied++;
    }
  }
  return copied;
}

for (const part of ['game', 'screenshots']) {
  const source = join(repoRoot, part);
  if (!existsSync(source)) {
    throw new Error('Ember Banner hand-in: missing ' + part + '/ in the repository');
  }
  const count = copyTree(source, join(outputDir, part));
  console.log('copied ' + count + ' files into ' + part + '/');
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log('wrote dossier.json (' + dossier.length + ' bytes) to ' + outputDir);
