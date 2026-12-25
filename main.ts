// TIDEBRIDGE VALE — hand-in program (Node 22, standard library only).
//
// The game is the static site in game/ beside this file: plain HTML and
// ES modules a desktop browser loads offline, no library and no network.
// This program's whole job is to hand that game in. It copies game/ and
// screenshots/ into the output directory the grader mounts, then writes
// dossier.json — the summary the judge reads — with the vendored make.fun
// library in vendor/makefun-game.ts, unchanged from the kit.
//
// Every path here is resolved from this file's own location, never from
// the working directory, because the grader may start the program from
// anywhere. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play the game locally with `node serve.ts`, then open the printed URL.

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const repoRoot = fileURLToPath(new URL(".", import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The caps the scorer enforces. Only text_max_bytes shapes the dossier
// bytes; the rest make this program refuse, loudly and locally, an entry
// the scorer would refuse silently: more than four screenshots or one
// over 256 KiB, a game/ tree over 993 entries or 48 MiB, a path over
// 1000 bytes. game/ shares /output's own 1000-entry cap with
// screenshots/ and dossier.json, so it leaves them room.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  const from = join(repoRoot, name);
  const to = join(outputDir, name);
  // Create the destination, never delete it: on the grader the output
  // directory is a mount point and removing it fails for the
  // unprivileged user the program runs as.
  mkdirSync(to, { recursive: true });
  if (existsSync(from)) cpSync(from, to, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyTree("game");
copyTree("screenshots");

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, "dossier.json"), dossier);
  console.log(`tidebridge-vale: game/, screenshots/ and dossier.json (${dossier.length} bytes) written to ${outputDir}`);
} catch (err) {
  if (err instanceof DossierError) {
    // The grader keeps this program's output from the entrant, so a local
    // run is where a refusal must be readable. Name the rule and stop.
    console.error(`tidebridge-vale: dossier refused — ${err.message}`);
    console.error("Fix the named file, then run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts");
    process.exitCode = 1;
  } else {
    throw err;
  }
}
