// Rootlight Hollow, a best-survival-game-20261130-2200 entry (Node 22, standard
// library only): the game is this directory's game/ folder, plain static files a
// desktop browser loads offline (game/index.html and its ES modules, no library and
// no network request), and this program hands it in. It copies game/ and
// screenshots/ from beside this file to /output and writes /output/dossier.json,
// the summary the judge reads, with the vendored make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: at most 4 screenshots of 256 KiB each, game/ at most
// 993 entries and 48 MiB, and the dossier text at most 160 KiB.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(entrySummary(out));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const line of preflight(out)) console.error(`  ${line}`);
  process.exitCode = 1;
}

/**
 * A one-line summary of the handed-in entry, so a local run shows what was built:
 * the game files, each screenshot with its size, and the dossier size. It also
 * reads the dossier back as JSON, so a truncated write is caught here, not at
 * submit time.
 */
function entrySummary(dir: string): string {
  const shots = listFiles(join(dir, 'screenshots'));
  const gameFiles = countTree(join(dir, 'game'));
  const dossierText = readFileSync(join(dir, 'dossier.json'), 'utf8');
  const dossier = JSON.parse(dossierText) as { images?: unknown[] };
  const shotLines = shots.map((name) => {
    const bytes = lstatSync(join(dir, 'screenshots', name)).size;
    return `    ${name} (${bytes.toLocaleString('en-US')} bytes)`;
  });
  return [
    'Rootlight Hollow handed in:',
    `  game/: ${gameFiles.files} files, ${gameFiles.bytes.toLocaleString('en-US')} bytes`,
    `  screenshots/ (${shots.length}, dossier holds ${Array.isArray(dossier.images) ? dossier.images.length : 0}):`,
    ...shotLines,
    `  dossier.json: ${dossierText.length.toLocaleString('en-US')} bytes`,
  ].join('\n');
}

/**
 * A quick local pre-flight over the entry, so a refusal names its cause before
 * anything is submitted: game/index.html present and small enough, screenshots
 * 3 to 4 and each a PNG or JPEG under 256 KiB, game/ within its file and byte
 * caps, and no path over 1000 bytes.
 */
function preflight(dir: string): string[] {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  const index = join(gameDir, 'index.html');
  if (!existsSync(index)) {
    found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  } else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) {
    found.push(`dossier cap: game/index.html is ${lstatSync(index).size.toLocaleString('en-US')} bytes (max ${INDEX_HTML_MAX_BYTES.toLocaleString('en-US')})`);
  }
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const shots = listFiles(shotsDir);
    if (shots.length < 3) found.push(`dossier: screenshots/ holds ${shots.length} images (3 to 4 expected)`);
    if (shots.length > Math.min(caps.screenshots.max, DOSSIER_MAX_IMAGES)) {
      found.push(`dossier cap: screenshots/ has ${shots.length} files (max ${caps.screenshots.max})`);
    }
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      const bytes = lstatSync(path).size;
      const maxShot = Math.min(caps.screenshots.max_bytes, DOSSIER_MAX_BYTES);
      if (bytes > maxShot) found.push(`dossier cap: screenshots/${name} is ${bytes.toLocaleString('en-US')} bytes (max ${maxShot.toLocaleString('en-US')})`);
      const head = readFileSync(path).subarray(0, 8);
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  const tree = countTree(gameDir);
  if (tree.files > caps.game_max_files) found.push(`dossier cap: game/ has ${tree.files} files (max ${caps.game_max_files})`);
  if (tree.bytes > caps.game_max_bytes) found.push(`dossier cap: game/'s files come to ${tree.bytes.toLocaleString('en-US')} bytes (max ${caps.game_max_bytes.toLocaleString('en-US')})`);
  if (tree.longestPath > GAME_PATH_MAX_BYTES) found.push(`dossier cap: a path under game/ is ${tree.longestPath} bytes (max ${GAME_PATH_MAX_BYTES})`);
  return found;
}

function listFiles(dir: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
  } catch {
    return [];
  }
}

function countTree(dir: string): { files: number; bytes: number; longestPath: number } {
  let files = 0;
  let bytes = 0;
  let longestPath = 0;
  const stack: string[] = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    let entries;
    try {
      entries = readdirSync(rel === '' ? dir : join(dir, rel), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      if (Buffer.byteLength(path) > longestPath) longestPath = Buffer.byteLength(path);
      if (e.isDirectory()) stack.push(path);
      else if (e.isFile()) {
        files += 1;
        bytes += lstatSync(join(dir, path)).size;
      }
    }
  }
  return { files, bytes, longestPath };
}
