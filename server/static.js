import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';

const WURZEL = fileURLToPath(new URL('../public/', import.meta.url));
const TYPEN = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const PACKBAR = new Set(['.css', '.js', '.svg']);
const brotli = promisify(brotliCompress);
const gepackt = new Map(); // Jede Datei wird höchstens einmal komprimiert und bleibt im Speicher.

export async function statisch(req, res, pfad) {
  let rel;
  try { rel = normalize(decodeURIComponent(pfad)); } catch { return false; }
  const typ = TYPEN[extname(rel)];
  if (!typ || rel.includes('\0') || rel.startsWith('..') || rel.startsWith('/')) return false;
  const datei = join(WURZEL, rel);
  const info = await stat(datei).catch(() => null);
  if (!info?.isFile()) return false;

  const etag = `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
  // Schriften und Bilder ändern sich selten; CSS und JS werden bei jedem Aufruf per ETag geprüft.
  const kopf = { 'content-type': typ, etag, 'cache-control': PACKBAR.has(extname(rel)) ? 'no-cache' : 'public, max-age=604800', vary: 'accept-encoding' };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, kopf).end(); return true; }

  if (PACKBAR.has(extname(rel)) && /\bbr\b/.test(req.headers['accept-encoding'] ?? '')) {
    if (gepackt.get(rel)?.etag !== etag) {
      const daten = readFile(datei).then((d) => brotli(d, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }));
      gepackt.set(rel, { etag, daten });
      daten.catch(() => gepackt.delete(rel));
    }
    const daten = await gepackt.get(rel).daten;
    res.writeHead(200, { ...kopf, 'content-encoding': 'br', 'content-length': daten.length });
    res.end(req.method === 'HEAD' ? undefined : daten);
    return true;
  }
  res.writeHead(200, { ...kopf, 'content-length': info.size });
  if (req.method === 'HEAD') res.end();
  else createReadStream(datei).on('error', () => res.destroy()).pipe(res);
  return true;
}
