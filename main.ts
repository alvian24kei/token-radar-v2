// Token Radar v2 — the entry point (Node 22, standard library only).
//
// This program reads the sealed snapshot, fits the launch model from the snapshot's own
// figures (lib/fit.ts), ranks the genuine pre-token protocols, and writes the entry's
// output directory:
//
//   /output/board.json     the ranked board, {"rows": [...]}
//   /output/data.js        the same board plus the model, for the dashboard
//   /output/dashboard/    the static page (index.html, app.css, app.js)
//   /output/screenshots/  three headless-Chrome renders of the dashboard
//   /output/dossier.json  the judge's summary, built with the vendored make.fun library
//
// The snapshot is read from /input/snapshot.json in the scorer's container, or from
// --input <snapshot.json | directory> when run outside it; the output directory is
// --output <dir>, or MAKEFUN_OUTPUT_DIR, or /output.
//
// Deterministic: nothing here reads a clock, a random source or the filesystem order,
// so two runs over the same snapshot write byte-identical board.json, data.js and
// dossier.json.
//
// Outside the container, run it from the entry directory like this:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/fit.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps: the text cap shapes the dossier bytes, the rest refuse. */
const TEXT_CAP_BYTES = 65_536;
const SHOT_CAP = { max: 4, max_bytes: 524_288 };
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** A `--name <value>` flag out of the arguments, or the fallback when it is absent. */
function flag(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const paired = process.argv.find((a) => a.startsWith(`--${name}=`));
  return paired === undefined ? fallback : paired.slice(name.length + 3);
}

const givenInput = flag('input', '/input');
const snapPath = givenInput.endsWith('.json') ? givenInput : join(givenInput, 'snapshot.json');
if (!existsSync(snapPath)) {
  process.stderr.write(`token radar v2: no snapshot at ${snapPath}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const outDir = flag('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snap = parseSnapshot(readFileSync(snapPath, 'utf8'));
const { board, payload } = buildRadar(snap);
const problem = boardIssue(board, snap);
if (problem !== null) {
  process.stderr.write(`token radar v2: the model wrote a board the gate refuses: ${problem}\n`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outDir, 'data.js'), dataScript(payload));

/** Copy a directory's regular files into `into`, skipping dotfiles, returning what was copied. */
function carry(from: string, into: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(into, { recursive: true });
  const carried: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(into, name));
    carried.push(name);
  }
  return carried;
}

const dashCarried = carry(join(here, 'dashboard'), join(outDir, 'dashboard'));
const shotsCarried = carry(join(here, 'screenshots'), join(outDir, 'screenshots'));
if (shotsCarried.length < 3) {
  process.stderr.write(
    `token radar v2: screenshots/ holds ${shotsCarried.length} image${shotsCarried.length === 1 ? '' : 's'}: hand in 3 — the board, a detail view and a filtered view\n`,
  );
  process.exit(1);
}
for (const name of shotsCarried) {
  if (!SHOT_NAME.test(name)) {
    process.stderr.write(`token radar v2: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this output and compares bytes.
writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, { text_max_bytes: TEXT_CAP_BYTES, screenshots: SHOT_CAP, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

const top = board[0]!;
const last = board[board.length - 1]!;
const middle = board[Math.floor(board.length / 2)]!;
process.stdout.write(
  `token radar v2: ${snap.protocols.length} protocols, ${snap.watchlist.length} on the watchlist, ${board.length} rows scored (${payload.counts.early} early, ${payload.counts.live_total} live set aside, ${payload.counts.excluded} pre-token products excluded as wrapped, staked or bridged)\n` +
    `token radar v2: value fit ln(mcap) = ${payload.model.value.intercept} + ${payload.model.value.slope_tvl}*ln(TVL) ${payload.model.value.weight_growth}*(growth/100) ${payload.model.value.weight_age}*ln(1+age/365) on ${payload.model.value.peers} peers\n` +
    `token radar v2: held-out walk-forward median factor x${payload.model.tests.walk_forward.model_factor} (flat multiple x${payload.model.tests.walk_forward.base_factor}), five-fold mean x${payload.model.tests.folds_mean.model_factor} (flat x${payload.model.tests.folds_mean.base_factor})\n` +
    `token radar v2: top ${top.name} $${top.implied_value_usd.toLocaleString('en-US')}, median ${middle.name} $${middle.implied_value_usd.toLocaleString('en-US')}, bottom ${last.name} $${last.implied_value_usd.toLocaleString('en-US')}\n` +
    `token radar v2: wrote ${join(outDir, 'board.json')}, ${join(outDir, 'data.js')}, ${join(outDir, 'dashboard')} (${dashCarried.length} files), ${join(outDir, 'screenshots')} (${shotsCarried.length} images) and ${join(outDir, 'dossier.json')}\n`,
);
