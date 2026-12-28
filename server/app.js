import { createServer } from 'node:http';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import * as seiten from './pages.js';
import { impressum, datenschutz } from './legal.js';
import { ADMIN_ROUTEN, anmeldung, anmelden } from './admin.js';
import { begrenzer, fingerabdruck, gleich, zufall } from './auth.js';
import { statisch } from './static.js';
import { YACHTFELDER, YACHTTEXTE, THEMEN } from './db.js';

const MAX_FORMULAR = 64 * 1024;
const TINKER = readFileSync(new URL('./tinker.html', import.meta.url), 'utf8');

class HttpFehler extends Error {
  constructor(status, titel, text) { super(titel); Object.assign(this, { status, titel, text }); }
}

async function leseFormular(req) {
  if (!(req.headers['content-type'] ?? '').startsWith('application/x-www-form-urlencoded')) throw new HttpFehler(415, 'Falsches Format', 'Dieses Formular konnte nicht gelesen werden.');
  const teile = [];
  let laenge = 0;
  for await (const t of req) {
    if ((laenge += t.length) > MAX_FORMULAR) throw new HttpFehler(413, 'Zu lang', 'Die Eingabe ist zu lang.');
    teile.push(t);
  }
  return Object.fromEntries(new URLSearchParams(Buffer.concat(teile).toString('utf8')));
}

// ---------- Öffentliche Schnittstelle ----------
const oeffentlich = (y) => ({
  slug: y.slug, name: y.name, werft: { slug: y.werft_slug, name: y.werft, land: y.werft_land }, laenge_m: y.laenge, antriebsart: y.antriebsart || null,
  ...Object.fromEntries([...Object.keys(YACHTFELDER), ...Object.keys(YACHTTEXTE)].map((k) => [k, y[k] || null])), geaendert: y.geaendert,
});
const apiYachten = ({ db }) => ({ json: db.yachten().map(oeffentlich) });
const apiYacht = ({ db, params }) => { const y = db.yacht(params[0]); return y ? { json: { ...oeffentlich(y), aenderungen: db.aenderungen(y.id).map(({ zeit, feld, alt, neu }) => ({ zeit, feld, alt, neu })) } } : null; };
const apiWerften = ({ db }) => ({ json: db.werften().map(({ slug, name, land, gegruendet, standorte, beschreibung, anzahl }) => ({ slug, name, land, gegruendet: gegruendet || null, standorte: standorte || null, beschreibung: beschreibung || null, yachten: anzahl })) });

function kontaktSenden(ctx) {
  const f = ctx.form;
  if (f.website) return { ort: '/kontakt?gesendet' }; // Verstecktes Feld ausgefüllt: ein Bot.
  const text = (f.text ?? '').replace(/\r\n?/g, '\n').trim();
  const email = (f.email ?? '').trim();
  const fehler = [];
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email) || email.length > 200) fehler.push('Bitte eine gültige E-Mail-Adresse angeben.');
  if (!text) fehler.push('Die Nachricht fehlt.');
  if (text.length > 5000) fehler.push('Die Nachricht darf höchstens 5.000 Zeichen haben.');
  if (f.einwilligung !== '1') fehler.push('Bitte der Datenschutzerklärung zustimmen.');
  if (!fehler.length && !ctx.grenzen.kontakt(ctx.ip)) fehler.push('Sie haben gerade mehrere Nachrichten geschickt. Bitte versuchen Sie es in einer Stunde noch einmal.');
  if (fehler.length) return { html: seiten.kontakt(ctx, f, fehler), status: 422 };
  ctx.db.neueNachricht({ thema: THEMEN[Number(f.thema)] ?? THEMEN.at(-1), name: (f.name ?? '').trim().slice(0, 120), email, yacht_id: ctx.db.yacht(f.yacht ?? '')?.id ?? null, text });
  return { ort: '/kontakt?gesendet' };
}

const OEFFENTLICHE_SEITEN = ['/', '/katalog', '/werften', '/vergleich', '/tinker', '/methode', '/kontakt', '/impressum', '/datenschutz'];
const sitemap = ({ db, basis }) => ({
  text: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...OEFFENTLICHE_SEITEN, ...db.yachten().map((y) => `/yachten/${y.slug}`), ...db.werften().map((w) => `/werften/${w.slug}`)].map((p) => `<url><loc>${basis}${p}</loc></url>`).join('')}</urlset>\n`,
  typ: 'application/xml; charset=utf-8',
});

const html = (fn) => (ctx) => { const s = fn(ctx); return s && { html: s }; };
const ROUTEN = [
  ['GET', /^\/$/, html(seiten.start)],
  ['GET', /^\/katalog$/, html(seiten.katalog)],
  ['GET', /^\/yachten$/, () => ({ ort: '/katalog' })],
  ['GET', /^\/yachten\/([a-z0-9-]+)$/, html(seiten.yacht)],
  ['GET', /^\/werften$/, html(seiten.werften)],
  ['GET', /^\/werften\/([a-z0-9-]+)$/, html(seiten.werft)],
  ['GET', /^\/vergleich$/, html(seiten.vergleich)],
  ['GET', /^\/methode$/, html(seiten.methode)],
  ['GET', /^\/kontakt$/, html((ctx) => seiten.kontakt(ctx))],
  ['POST', /^\/kontakt$/, kontaktSenden],
  ['GET', /^\/tinker$/, () => ({ html: TINKER })],
  ['GET', /^\/impressum$/, html(impressum)],
  ['GET', /^\/datenschutz$/, html(datenschutz)],
  ['GET', /^\/api\/yachten$/, apiYachten],
  ['GET', /^\/api\/yachten\/([a-z0-9-]+)$/, apiYacht],
  ['GET', /^\/api\/werften$/, apiWerften],
  ['GET', /^\/healthz$/, ({ db }) => { db.stand(); return { text: 'ok\n', typ: 'text/plain' }; }],
  ['GET', /^\/robots\.txt$/, ({ basis }) => ({ text: `User-agent: *\nDisallow: /admin\nSitemap: ${basis}/sitemap.xml\n`, typ: 'text/plain' })],
  ['GET', /^\/sitemap\.xml$/, sitemap],
  ['GET', /^\/admin\/anmelden$/, anmeldung],
  ['POST', /^\/admin\/anmelden$/, anmelden],
];

async function sicherung({ db }) {
  const datei = join(tmpdir(), `speeryachts-${zufall()}.db`);
  try {
    db.sichern(datei);
    return { daten: await readFile(datei), typ: 'application/octet-stream', kopf: { 'content-disposition': `attachment; filename="speeryachts-${new Date().toISOString().slice(0, 10)}.db"` } };
  } finally { rmSync(datei, { force: true }); }
}

/** basisUrl: öffentliche Adresse, z. B. https://speer-yachts.de. Bestimmt Cookies, HSTS und Sitemap. */
export function createApp({ db, basisUrl = 'http://localhost:3000' }) {
  const basis = basisUrl.replace(/\/$/, '');
  const https = basis.startsWith('https:');
  const grenzen = { kontakt: begrenzer(5, 60 * 60 * 1000), anmeldung: begrenzer(10, 15 * 60 * 1000) };
  const adminRouten = [...ADMIN_ROUTEN, ['GET', /^\/admin\/sicherung$/, sicherung]];

  const schutz = {
    'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'cross-origin-opener-policy': 'same-origin',
    ...(https && { 'strict-transport-security': 'max-age=31536000' }),
  };

  async function bearbeite(req, res) {
    const url = new URL(req.url.replace(/^\/+/, '/'), 'http://intern');
    const pfad = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') || '/' : '/';
    const methode = req.method === 'HEAD' ? 'GET' : req.method;
    if (methode !== 'GET' && methode !== 'POST') throw new HttpFehler(405, 'Nicht erlaubt', 'Diese Art von Anfrage gibt es hier nicht.');
    if (methode === 'GET' && pfad.startsWith('/static/') && (await statisch(req, res, pfad.slice(8)))) return null;

    // Caddy läuft auf demselben Server und hängt die echte Adresse hinten an.
    const lokal = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
    const ip = (lokal && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress;
    const token = /(?:^|;\s*)sitzung=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1];
    const ctx = { db, url, ip, https, basis, grenzen, token, sitzung: token ? db.sitzung(fingerabdruck(token)) : undefined };

    if (methode === 'POST') {
      const herkunft = req.headers.origin;
      if (herkunft && (!URL.canParse(herkunft) || new URL(herkunft).host !== req.headers.host)) throw new HttpFehler(403, 'Nicht erlaubt', 'Dieses Formular wurde von einer fremden Seite abgeschickt.');
      ctx.form = await leseFormular(req);
    }
    const finde = (routen) => { for (const [m, muster, fn] of routen) { const t = m === methode && muster.exec(pfad); if (t) { ctx.params = t.slice(1); return fn; } } };
    let fn = finde(ROUTEN);
    if (!fn && (fn = finde(adminRouten))) {
      if (!ctx.sitzung) return { ort: '/admin/anmelden' };
      if (methode === 'POST' && !gleich(ctx.form.csrf ?? '', ctx.sitzung.csrf)) throw new HttpFehler(403, 'Sitzung abgelaufen', 'Bitte lade die Seite neu und versuche es noch einmal.');
    }
    const antwort = fn && (await fn(ctx));
    if (!antwort) throw new HttpFehler(404, 'Nicht gefunden', 'Diese Seite gibt es nicht oder nicht mehr.');
    return { ...antwort, privat: pfad.startsWith('/admin') };
  }

  return createServer(async (req, res) => {
    for (const [k, v] of Object.entries(schutz)) res.setHeader(k, v);
    let a;
    try { a = await bearbeite(req, res); } catch (e) {
      if (!(e instanceof HttpFehler)) console.error(req.method, req.url, e);
      if (res.headersSent) return res.destroy();
      const f = e instanceof HttpFehler ? e : { status: 500, titel: 'Fehler', text: 'Da ist etwas schiefgegangen. Bitte versuche es später noch einmal.' };
      a = req.url.startsWith('/api/') ? { json: { fehler: f.titel }, status: f.status } : { html: seiten.fehlerseite(f.titel, f.text), status: f.status };
      if (f.status === 413) res.setHeader('connection', 'close');
    }
    if (!a) return;
    if (a.ort) { res.writeHead(303, { location: a.ort, 'cache-control': 'no-store', ...a.kopf }).end(); return; }
    const daten = a.daten ?? Buffer.from(a.json ? JSON.stringify(a.json) : String(a.text ?? a.html));
    res.writeHead(a.status ?? 200, { 'content-type': a.json ? 'application/json; charset=utf-8' : a.typ ?? 'text/html; charset=utf-8', 'content-length': daten.length, 'cache-control': a.privat ? 'no-store' : 'no-cache', ...a.kopf });
    res.end(req.method === 'HEAD' ? undefined : daten);
  });
}
