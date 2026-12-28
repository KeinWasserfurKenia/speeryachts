import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { WERFTEN, YACHTEN } from './seed.js';

// Textfelder einer Yacht: Spalte -> Beschriftung. Reihenfolge = Reihenfolge im Datenblatt.
export const YACHTFELDER = {
  typ: 'Typ', stapellauf: 'Stapellauf', antrieb: 'Antrieb', breite: 'Breite', tiefgang: 'Tiefgang', bruttoraumzahl: 'Bruttoraumzahl',
  geschwindigkeit: 'Höchstgeschwindigkeit', reichweite: 'Reichweite', gaeste_crew: 'Gäste / Crew', design: 'Design',
};
export const YACHTTEXTE = { energie: 'Energiesystem', energiedaten: 'Energiedaten', quellen: 'Quellen' };
export const ANTRIEBSARTEN = { H2: 'Wasserstoff', DE: 'Diesel-elektrisch', PV: 'Solar', SL: 'Segel' };
export const PROFILE = {
  motor: { name: 'Motoryacht', r: 0.16, d: 'M0 100 L2 72 L100 72 L95 100Z M10 72 L16 48 L78 48 L86 72Z M22 48 L28 26 L62 26 L66 48Z M36 26 L40 8 L54 8 L56 26Z' },
  research: { name: 'Forschungsschiff', r: 0.17, d: 'M0 100 L2 70 L100 70 L96 100Z M8 70 L12 44 L60 44 L64 70Z M18 44 L22 24 L50 24 L52 44Z M70 70 L71 70 L86 6 L84 6Z' },
  cat: { name: 'Katamaran', r: 0.24, d: 'M0 100 L3 70 L100 70 L96 100Z M12 70 L20 36 L80 36 L90 70Z M30 36 L36 18 L70 18 L74 36Z' },
  sail: { name: 'Segelyacht', r: 0.5, d: 'M0 100 L2 90 L100 90 L94 100Z M30 90 L34 83 L62 83 L64 90Z M24 90 L24.8 0 L25.6 90Z M49 90 L49.8 3 L50.6 90Z M73 90 L73.8 9 L74.6 90Z' },
};
export const THEMEN = ['Quelle für [offen]', 'Fehler melden', 'Yacht vorschlagen', 'Presse & Sonstiges'];

const textspalten = [...Object.keys(YACHTFELDER), ...Object.keys(YACHTTEXTE)];
export const YACHTSPALTEN = ['name', 'werft_id', 'laenge', 'antriebsart', 'profil', 'hervorgehoben', 'sichtbar', ...textspalten];

// Jede Stufe läuft genau einmal. Neue Änderungen am Schema hinten anhängen, bestehende nie ändern.
const STUFEN = [`
  CREATE TABLE werften (
    id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, land TEXT NOT NULL,
    gegruendet TEXT NOT NULL DEFAULT '', standorte TEXT NOT NULL DEFAULT '', beschreibung TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE yachten (
    id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
    werft_id INTEGER NOT NULL REFERENCES werften(id), laenge REAL NOT NULL,
    antriebsart TEXT NOT NULL DEFAULT '', profil TEXT NOT NULL DEFAULT 'motor',
    hervorgehoben INTEGER NOT NULL DEFAULT 0, sichtbar INTEGER NOT NULL DEFAULT 1, geaendert TEXT NOT NULL,
    ${textspalten.map((s) => `${s} TEXT NOT NULL DEFAULT ''`).join(', ')}
  );
  CREATE TABLE aenderungen (
    id INTEGER PRIMARY KEY, yacht_id INTEGER NOT NULL REFERENCES yachten(id) ON DELETE CASCADE,
    zeit TEXT NOT NULL, feld TEXT NOT NULL, alt TEXT NOT NULL, neu TEXT NOT NULL
  );
  CREATE TABLE nachrichten (
    id INTEGER PRIMARY KEY, zeit TEXT NOT NULL, thema TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL,
    yacht_id INTEGER REFERENCES yachten(id) ON DELETE SET NULL, text TEXT NOT NULL, erledigt INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE einstellungen (schluessel TEXT PRIMARY KEY, wert TEXT NOT NULL);
  CREATE TABLE admins (id INTEGER PRIMARY KEY, benutzer TEXT NOT NULL UNIQUE, passwort TEXT NOT NULL);
  CREATE TABLE sitzungen (
    token TEXT PRIMARY KEY, admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    csrf TEXT NOT NULL, ablauf INTEGER NOT NULL
  );
`, `
  -- Angaben für Impressum und Datenschutz. Im Admin-Bereich bereits Ausgefülltes bleibt stehen.
  INSERT INTO einstellungen (schluessel, wert) VALUES
    ('name', 'Tizian Speer'),
    ('strasse', 'Scharitzerstraße 31'),
    ('ort', '4020 Linz'),
    ('land', 'Österreich'),
    ('email', 'tizian.speer@speer-yachts.com'),
    ('recht', 'at'),
    ('hoster', 'Oracle Austria GmbH, Wien (Oracle Cloud Infrastructure)'),
    ('behoerde', 'Österreichische Datenschutzbehörde, Barichgasse 40–42, 1030 Wien'),
    ('stand', '2026-12-28T12:00:00.000Z')
  ON CONFLICT (schluessel) DO UPDATE SET wert = excluded.wert WHERE wert = '';
`];

export const jetzt = () => new Date().toISOString();

export function slugify(s) {
  return s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'eintrag';
}

export function openDb(pfad) {
  if (pfad !== ':memory:') mkdirSync(dirname(pfad), { recursive: true });
  const db = new DatabaseSync(pfad);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;');

  const all = (sql, ...w) => db.prepare(sql).all(...w);
  const get = (sql, ...w) => db.prepare(sql).get(...w);
  const run = (sql, ...w) => db.prepare(sql).run(...w);
  const insert = (tabelle, werte) => {
    const s = Object.keys(werte);
    return Number(run(`INSERT INTO ${tabelle} (${s.join(', ')}) VALUES (${s.map(() => '?').join(', ')})`, ...Object.values(werte)).lastInsertRowid);
  };
  const update = (tabelle, id, werte) =>
    run(`UPDATE ${tabelle} SET ${Object.keys(werte).map((s) => `${s} = ?`).join(', ')} WHERE id = ?`, ...Object.values(werte), id);
  const tx = (fn) => {
    db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };

  tx(() => {
    const stand = get('PRAGMA user_version').user_version;
    STUFEN.slice(stand).forEach((sql) => db.exec(sql));
    // Nie zurückstufen: Nach einem Rückfall auf ältere Software bleibt das neuere Schema bestehen.
    if (stand < STUFEN.length) db.exec(`PRAGMA user_version = ${STUFEN.length}`);
    if (stand === 0) {
      const ids = Object.fromEntries(WERFTEN.map((w) => [w.slug, insert('werften', w)]));
      for (const { werft, ...y } of YACHTEN) insert('yachten', { ...y, werft_id: ids[werft], geaendert: jetzt() });
    }
  });

  const freierSlug = (tabelle, name) => {
    const basis = slugify(name);
    let slug = basis;
    for (let i = 2; get(`SELECT 1 FROM ${tabelle} WHERE slug = ?`, slug); i++) slug = `${basis}-${i}`;
    return slug;
  };
  const YACHT = `SELECT y.*, w.name AS werft, w.slug AS werft_slug, w.land AS werft_land FROM yachten y JOIN werften w ON w.id = y.werft_id`;

  return {
    close: () => db.close(),
    sichern: (ziel) => run('VACUUM INTO ?', ziel),

    yachten: () => all(`${YACHT} WHERE y.sichtbar = 1 ORDER BY y.laenge DESC, y.name`),
    alleYachten: () => all(`${YACHT} ORDER BY y.name COLLATE NOCASE`),
    yacht: (slug) => get(`${YACHT} WHERE y.slug = ? AND y.sichtbar = 1`, slug),
    yachtNachId: (id) => get(`${YACHT} WHERE y.id = ?`, id),
    aenderungen: (yachtId, limit = 50) => all('SELECT * FROM aenderungen WHERE yacht_id = ? ORDER BY id DESC LIMIT ?', yachtId, limit),
    stand: () => get('SELECT max(geaendert) AS t FROM yachten').t ?? jetzt(),
    neueYacht: (werte) => insert('yachten', { ...werte, slug: freierSlug('yachten', werte.name), geaendert: jetzt() }),
    // Speichert die Yacht und schreibt jede inhaltliche Änderung in das öffentliche Änderungsprotokoll.
    speichereYacht: (id, neu) => tx(() => {
      const alt = get(`${YACHT} WHERE y.id = ?`, id);
      const zeit = jetzt();
      const log = (feld, a, n) => { if (String(a) !== String(n)) insert('aenderungen', { yacht_id: id, zeit, feld, alt: String(a), neu: String(n) }); };
      log('Name', alt.name, neu.name);
      log('Werft', alt.werft, get('SELECT name FROM werften WHERE id = ?', neu.werft_id).name);
      log('Länge', alt.laenge, neu.laenge);
      for (const [s, name] of Object.entries({ ...YACHTFELDER, ...YACHTTEXTE })) log(name, alt[s], neu[s]);
      update('yachten', id, { ...neu, geaendert: zeit });
    }),
    loescheYacht: (id) => run('DELETE FROM yachten WHERE id = ?', id),

    werften: () => all(`SELECT w.*, count(y.id) AS anzahl FROM werften w LEFT JOIN yachten y ON y.werft_id = w.id AND y.sichtbar = 1 GROUP BY w.id ORDER BY w.name COLLATE NOCASE`),
    werft: (slug) => get('SELECT * FROM werften WHERE slug = ?', slug),
    werftNachId: (id) => get('SELECT * FROM werften WHERE id = ?', id),
    neueWerft: (werte) => insert('werften', { ...werte, slug: freierSlug('werften', werte.name) }),
    speichereWerft: (id, werte) => update('werften', id, werte),
    werftBelegt: (id) => !!get('SELECT 1 FROM yachten WHERE werft_id = ?', id),
    loescheWerft: (id) => run('DELETE FROM werften WHERE id = ?', id),

    neueNachricht: (werte) => insert('nachrichten', { ...werte, zeit: jetzt() }),
    nachrichten: (erledigt) => all(`SELECT n.*, y.name AS yacht FROM nachrichten n LEFT JOIN yachten y ON y.id = n.yacht_id WHERE n.erledigt = ? ORDER BY n.id DESC`, erledigt ? 1 : 0),
    offeneNachrichten: () => get('SELECT count(*) AS n FROM nachrichten WHERE erledigt = 0').n,
    setzeErledigt: (id, erledigt) => run('UPDATE nachrichten SET erledigt = ? WHERE id = ?', erledigt ? 1 : 0, id),
    loescheNachricht: (id) => run('DELETE FROM nachrichten WHERE id = ?', id),

    einstellungen: () => Object.fromEntries(all('SELECT * FROM einstellungen').map((e) => [e.schluessel, e.wert])),
    speichereEinstellungen: (werte) => tx(() => {
      for (const [k, v] of Object.entries(werte)) run('INSERT INTO einstellungen VALUES (?, ?) ON CONFLICT (schluessel) DO UPDATE SET wert = excluded.wert', k, v);
    }),

    admin: (benutzer) => get('SELECT * FROM admins WHERE benutzer = ?', benutzer),
    adminVorhanden: () => !!get('SELECT 1 FROM admins'),
    // Neues Passwort beendet alle bestehenden Anmeldungen.
    setzeAdmin: (benutzer, passwort) => tx(() => {
      run('INSERT INTO admins (benutzer, passwort) VALUES (?, ?) ON CONFLICT (benutzer) DO UPDATE SET passwort = excluded.passwort', benutzer, passwort);
      run('DELETE FROM sitzungen WHERE admin_id = (SELECT id FROM admins WHERE benutzer = ?)', benutzer);
    }),
    neueSitzung: (werte) => { run('DELETE FROM sitzungen WHERE ablauf < ?', Date.now()); run('INSERT INTO sitzungen (token, admin_id, csrf, ablauf) VALUES (?, ?, ?, ?)', werte.token, werte.admin_id, werte.csrf, werte.ablauf); },
    sitzung: (token) => get('SELECT s.csrf, a.id, a.benutzer FROM sitzungen s JOIN admins a ON a.id = s.admin_id WHERE s.token = ? AND s.ablauf > ?', token, Date.now()),
    loescheSitzung: (token) => run('DELETE FROM sitzungen WHERE token = ?', token),
  };
}
