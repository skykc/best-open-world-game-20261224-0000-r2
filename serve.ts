// TIDEBRIDGE VALE — a tiny static server for play-testing game/ locally.
// Standard library only. Run `node serve.ts`, open http://localhost:8080.
// Screenshot presets live at /?shot=1 .. /?shot=4 (four angles, rising flood).

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const gameRoot = join(fileURLToPath(new URL(".", import.meta.url)), "game");
const port = Number(process.env.PORT ?? 8080);

const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
};

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    const rel = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
    const file = join(gameRoot, rel === "/" ? "index.html" : rel);
    if (!file.startsWith(gameRoot)) throw new Error("outside game/");
    const body = await readFile(file);
    res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found in the vale");
  }
}).listen(port, () => {
  console.log(`TIDEBRIDGE VALE at http://localhost:${port} — every bridge you raise drowns another road`);
});
