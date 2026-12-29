import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb, slugify } from '../server/db.js';
import { createApp } from '../server/app.js';
import { hashPasswort } from '../server/auth.js';

const ordner = mkdtempSync(join(tmpdir(), 'speer-'));
const pfad = join(ordner, 'test.db');
let db, server, basis;
const PASSWORT = 'ein-langes-passwort';

before(async () => {
  db = openDb(pfad);
  db.setzeAdmin('admin', await hashPasswort(PASSWORT));
  server = createApp({ db, basisUrl: 'https://test.example' });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  basis = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); server.closeAllConnections(); db.close(); rmSync(ordner, { recursive: true }); });

const hole = (p, o = {}) => fetch(basis + p, { redirect: 'manual', ...o });
const sende = (p, werte, kopf = {}) => hole(p, { method: 'POST', body: new URLSearchParams(werte), headers: { 'x-forwarded-for': '10.0.0.1', ...kopf } });
async function anmelden(ip = '10.1.1.1') {
  const r = await sende('/admin/anmelden', { benutzer: 'admin', passwort: PASSWORT }, { 'x-forwarded-for': ip });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const csrf = /name="csrf" value="([^"]+)"/.exec(await (await hole('/admin', { headers: { cookie } })).text())[1];
  return { cookie, csrf, r };
}
const nachricht = { thema: '1', name: 'Kim', email: 'kim@example.org', text: 'Länge stimmt nicht', einwilligung: '1', website: '' };

test('alle öffentlichen Seiten antworten', async () => {
  const seiten = ['/', '/tinker', '/kontakt', '/impressum', '/datenschutz', '/sitemap.xml', '/robots.txt', '/healthz'];
  for (const s of seiten) {
    const r = await hole(s);
    assert.equal(r.status, 200, s);
    assert.doesNotMatch(await r.text(), /undefined|NaN|\[object/, s);
    assert.match(r.headers.get('content-security-policy'), /default-src 'none'/);
  }
});

test('nur Tinker steht auf der Website, mit beiden Varianten', async () => {
  const text = async (p) => (await hole(p)).text();
  const start = await text('/');
  assert.match(start, /href="\/tinker#s4"/);
  assert.match(start, /Halbgleiter[\s\S]*Verdränger/);
  const tinker = await text('/tinker');
  assert.match(tinker, /data-v="A"[\s\S]*data-v="B"[\s\S]*id="planBig"[\s\S]*id="stand"[\s\S]*id="technik"[\s\S]*<dialog id="lb">/);
  for (const s of [start, tinker, await text('/kontakt'), await text('/impressum')]) {
    assert.doesNotMatch(s, /href="\/(katalog|werften|vergleich|methode|yachten)/);
    for (const y of db.yachten()) assert.ok(!s.includes(y.name), y.name);
    for (const w of db.werften()) assert.ok(!s.includes(w.name), w.name);
  }
  for (const alt of ['/katalog', '/vergleich', '/werften', '/methode', '/yachten/koru', '/werften/feadship']) {
    const r = await hole(alt, { redirect: 'manual' });
    assert.equal(r.status, 303, alt);
    assert.equal(r.headers.get('location'), '/', alt);
  }
  assert.equal((await hole('/api/yachten')).status, 404);
  assert.doesNotMatch(await text('/sitemap.xml'), /yachten|werften|katalog/);
});

test('unbekannte Adressen, Pfadtricks und falsche Methoden', async () => {
  for (const s of ['/gibtsnicht', '/yachten/nein/mehr', '/api/yachten/nein', '/static/nein.css', '/static/%2e%2e%2fpackage.json', '/static/..%2f..%2fserver%2fapp.js', '/static/%E0%A4%A']) assert.equal((await hole(s)).status, 404, s);
  assert.equal((await hole('/', { method: 'DELETE' })).status, 405);
});

test('statische Dateien: komprimiert und mit ETag', async () => {
  const r = await hole('/static/css/site.css', { headers: { 'accept-encoding': 'br' } });
  assert.equal(r.headers.get('content-encoding'), 'br');
  assert.match(await r.text(), /Outfit/);
  assert.equal((await hole('/static/css/site.css', { headers: { 'if-none-match': r.headers.get('etag') } })).status, 304);
});

test('Kontaktformular prüft, speichert und bremst', async () => {
  assert.equal((await sende('/kontakt', { ...nachricht, email: 'quatsch' })).status, 422);
  assert.equal((await sende('/kontakt', { ...nachricht, einwilligung: '' })).status, 422);
  assert.equal((await sende('/kontakt', nachricht, { origin: 'https://boese.example' })).status, 403);
  assert.equal((await sende('/kontakt', { ...nachricht, text: 'x'.repeat(70000) })).status, 413);
  assert.equal((await sende('/kontakt', { ...nachricht, website: 'spam' })).status, 303);
  assert.equal(db.offeneNachrichten(), 0);
  for (let i = 0; i < 5; i++) assert.equal((await sende('/kontakt', nachricht)).status, 303);
  assert.equal((await sende('/kontakt', nachricht)).status, 422);
  assert.equal((await sende('/kontakt', nachricht, { 'x-forwarded-for': '10.0.0.1, 10.0.0.2' })).status, 303);
  assert.equal(db.offeneNachrichten(), 6);
  assert.equal(db.nachrichten(false).at(-1).yacht, null);
});

test('Eingaben werden im HTML maskiert', async () => {
  const boese = '<script>alert(1)</script>';
  assert.ok(!(await (await sende('/kontakt', { ...nachricht, name: `"${boese}`, text: boese, email: 'x' })).text()).includes(boese));
  db.neueNachricht({ thema: 'x', name: boese, email: 'a@b.de', yacht_id: null, text: boese });
  const { cookie } = await anmelden('10.1.1.2');
  assert.ok(!(await (await hole('/admin/nachrichten', { headers: { cookie } })).text()).includes(boese));
});

test('Admin ist nur mit Anmeldung und CSRF-Token erreichbar', async () => {
  for (const s of ['/admin', '/admin/yachten', '/admin/sicherung', '/admin/konto']) assert.equal((await hole(s)).headers.get('location'), '/admin/anmelden', s);
  assert.equal((await sende('/admin/yachten/1/loeschen', {})).headers.get('location'), '/admin/anmelden');
  assert.equal((await sende('/admin/anmelden', { benutzer: 'admin', passwort: 'falsch' })).status, 401);
  assert.equal((await sende('/admin/anmelden', { benutzer: 'niemand', passwort: 'falsch' })).status, 401);
  const { cookie, r } = await anmelden();
  assert.match(r.headers.get('set-cookie'), /HttpOnly; SameSite=Strict; Max-Age=\d+; Secure/);
  assert.equal((await sende('/admin/yachten/1/loeschen', { csrf: 'falsch' }, { cookie })).status, 403);
  assert.ok(db.yachtNachId(1));
});

test('zu viele Anmeldeversuche werden gebremst', async () => {
  let r;
  for (let i = 0; i < 11; i++) r = await sende('/admin/anmelden', { benutzer: 'admin', passwort: 'x' }, { 'x-forwarded-for': '10.9.9.9' });
  assert.equal(r.status, 429);
});

test('Yacht anlegen, ändern, verstecken, löschen', async () => {
  const { cookie, csrf } = await anmelden('10.1.1.3');
  const post = (p, w) => sende(p, { csrf, ...w }, { cookie });
  const y = { name: 'Größte Öse', werft_id: '1', laenge: '50,5', profil: 'motor', sichtbar: '1', quellen: 'Werft, 2024: https://example.org/a' };
  assert.equal((await post('/admin/yachten/neu', { ...y, laenge: 'viel' })).status, 422);
  assert.equal((await post('/admin/yachten/neu', { ...y, profil: 'constructor' })).status, 422);
  const ort = (await post('/admin/yachten/neu', y)).headers.get('location');
  const id = /\d+/.exec(ort)[0];
  assert.equal(db.yachtNachId(id).laenge, 50.5);

  await post(`/admin/yachten/${id}`, { ...y, laenge: '52', breite: '9 m' });
  assert.equal(db.yachtNachId(id).laenge, 52);
  assert.deepEqual(db.aenderungen(Number(id)).map((a) => [a.feld, a.alt, a.neu]), [['Breite', '', '9 m'], ['Länge', '50.5', '52']]);

  await post(`/admin/yachten/${id}`, { ...y, sichtbar: '' });
  assert.equal(db.yachtNachId(id).sichtbar, 0);
  await post(`/admin/yachten/${id}/loeschen`, {});
  assert.equal(db.yachtNachId(id), undefined);
});

test('Werft mit Yachten lässt sich nicht löschen', async () => {
  const { cookie, csrf } = await anmelden('10.1.1.4');
  await sende('/admin/werften/1/loeschen', { csrf }, { cookie });
  assert.ok(db.werftNachId(1));
  const ort = (await sende('/admin/werften/neu', { csrf, name: 'Neue Werft', land: 'Italien' }, { cookie })).headers.get('location');
  const neu = Number(/\d+/.exec(ort)[0]);
  assert.ok(db.werftNachId(neu));
  await sende(`${ort.split('?')[0]}/loeschen`, { csrf }, { cookie });
  assert.equal(db.werftNachId(neu), undefined);
});

test('Impressum füllt sich aus den Einstellungen', async () => {
  for (const p of ['/impressum', '/datenschutz']) {
    const start = await (await hole(p)).text();
    assert.match(start, /Tizian Speer[\s\S]*4020 Linz/, p); assert.doesNotMatch(start, /Platzhalter/, p);
  }
  const { cookie, csrf } = await anmelden('10.1.1.5');
  await sende('/admin/einstellungen', { csrf, name: 'Testfirma', strasse: 'Weg 1', ort: '1010 Wien', land: 'Österreich', email: 'a@b.at', hoster: 'Oracle', behoerde: 'DSB', recht: 'at', frist: '5' }, { cookie });
  const t = await (await hole('/impressum')).text();
  assert.match(t, /Testfirma/); assert.match(t, /§ 5 ECG/); assert.doesNotMatch(t, /Platzhalter/);
  assert.match(await (await hole('/kontakt?gesendet')).text(), /innerhalb von 5 Werktagen/);
});

test('Sicherung herunterladen und Passwortwechsel beendet Sitzungen', async () => {
  const { cookie, csrf } = await anmelden('10.1.1.6');
  const daten = Buffer.from(await (await hole('/admin/sicherung', { headers: { cookie } })).arrayBuffer());
  assert.equal(daten.subarray(0, 15).toString(), 'SQLite format 3');
  const kopf = { cookie, 'x-forwarded-for': '10.1.1.6' };
  assert.equal((await sende('/admin/konto', { csrf, alt: 'falsch', neu: 'neues-langes-passwort' }, kopf)).status, 422);
  assert.equal((await sende('/admin/konto', { csrf, alt: PASSWORT, neu: 'neues-langes-passwort' }, kopf)).status, 303);
  assert.equal((await hole('/admin', { headers: { cookie } })).headers.get('location'), '/admin/anmelden');
});

test('Kommandozeile: sichern behält 14 Tage, einrichten nur einmal', () => {
  const ziel = join(ordner, 'sicherung');
  const lauf = (...a) => execFileSync(process.execPath, ['bin/admin.js', ...a], { env: { ...process.env, DB_PATH: join(ordner, 'cli.db') }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  assert.match(lauf('einrichten'), /Passwort: \S{16}/);
  assert.equal(lauf('einrichten'), '');
  lauf('sichern', ziel);
  for (let i = 10; i < 30; i++) writeFileSync(join(ziel, `speeryachts-2020-01-${i}.db`), '');
  lauf('sichern', ziel);
  const reste = readdirSync(ziel);
  assert.equal(reste.length, 14);
  assert.ok(reste.includes(`speeryachts-${new Date().toISOString().slice(0, 10)}.db`));
});

test('slugify', () => assert.equal(slugify('Größte Öse № 2!'), 'groesste-oese-2'));
