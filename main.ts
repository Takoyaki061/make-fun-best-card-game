// TIDEBOUND hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ beside this file into /output (or
// $MAKEFUN_OUTPUT_DIR outside the grader) and writes /output/dossier.json
// with the kit's vendored buildDossier, byte for byte as the gate rebuilds it.
// Before copying, it preflights the screenshots so a local run fails loudly
// with the exact file at fault instead of a bare dossier refusal.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Every screenshot problem a local run can name before the dossier is built. */
function screenshotProblems(dir: string): string[] {
  const problems: string[] = [];
  if (!existsSync(dir)) return [`screenshots/ is missing (it holds 3 or 4 PNG or JPEG screenshots)`];
  const shots = readdirSync(dir).filter((name) => !name.startsWith('.')).sort();
  if (shots.length < 3 || shots.length > 4) {
    problems.push(`screenshots/ holds ${shots.length} files (${shots.join(', ')}); it must hold 3 or 4`);
  }
  for (const name of shots) {
    const bytes = statSync(join(dir, name)).size;
    if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes (max 262144)`);
    if (!/\.(png|jpe?g)$/i.test(name)) problems.push(`screenshots/${name} is not a PNG or JPEG`);
  }
  return problems;
}

/** Pixel size from a JPEG's SOF marker or a PNG's IHDR, without decoding it. */
function imageSize(path: string): { width: number; height: number } | null {
  const bytes = readFileSync(path);
  if (bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  for (let i = 2; i + 9 < bytes.length; i++) {
    if (bytes[i] !== 0xff) continue;
    const marker = bytes[i + 1]!;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
    }
    i += 1 + bytes.readUInt16BE(i + 2);
  }
  return null;
}

/** The gate's screenshot geometry: long side at most 1280, short side at least 480. */
function screenshotGeometryProblems(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const problems: string[] = [];
  for (const name of readdirSync(dir).filter((n) => !n.startsWith('.')).sort()) {
    const size = imageSize(join(dir, name));
    if (!size) {
      problems.push(`screenshots/${name} has no readable PNG/JPEG header`);
      continue;
    }
    const long = Math.max(size.width, size.height);
    const short = Math.min(size.width, size.height);
    if (long > 1280) problems.push(`screenshots/${name} is ${size.width}x${size.height}; long side over 1280`);
    if (short < 480) problems.push(`screenshots/${name} is ${size.width}x${size.height}; short side under 480`);
  }
  return problems;
}

const problems = [
  ...screenshotProblems(join(here, 'screenshots')),
  ...screenshotGeometryProblems(join(here, 'screenshots')),
];
if (!existsSync(join(here, 'game', 'index.html'))) {
  problems.push('game/index.html is missing (the page a browser opens)');
}
if (problems.length > 0) {
  for (const problem of problems) console.error(`main.ts preflight: ${problem}`);
  process.exitCode = 1;
} else {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
    console.log('main.ts: game/, screenshots/ and dossier.json written to', out);
  } catch (err) {
    console.error(`main.ts: no dossier.json written: ${(err as Error).message}`);
    process.exitCode = 1;
  }
}
