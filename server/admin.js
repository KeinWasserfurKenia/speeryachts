import { h, raw, zeitpunkt, meter } from './html.js';
import { YACHTFELDER, YACHTTEXTE, ANTRIEBSARTEN, PROFILE } from './db.js';
import { EINSTELLUNGEN, fehlend } from './legal.js';
import { hashPasswort, pruefePasswort, zufall, fingerabdruck, MIN_PASSWORT } from './auth.js';

const SITZUNG_MS = 7 * 24 * 60 * 60 * 1000;
const NAV = [['', 'Übersicht'], ['nachrichten', 'Nachrichten'], ['yachten', 'Yachten'], ['werften', 'Werften'], ['einstellungen', 'Impressum & Angaben'], ['konto', 'Konto & Sicherung']];

const rahmen = (ctx, titel, inhalt, aktiv) => h`${raw('<!doctype html>')}
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>${titel} · Speer-Yachts Verwaltung</title><link rel="icon" href="/static/img/icon.png"><link rel="stylesheet" href="/static/css/site.css"><script src="/static/js/theme.js"></script><script src="/static/js/site.js" defer></script></head>
<body class="admin"><header class="kopf"><div class="breite"><a class="marke" href="/admin"><img src="/static/img/logo.png" alt="" width="56" height="55"><span>SPEER<i>—</i>YACHTS</span></a>
${ctx.sitzung && h`<nav aria-label="Verwaltung">${NAV.map(([p, n]) => h`<a href="/admin${p && `/${p}`}"${p === aktiv && raw(' aria-current="page"')}>${n}${p === 'nachrichten' && ctx.db.offeneNachrichten() > 0 && ` (${ctx.db.offeneNachrichten()})`}</a>`)}</nav>
<form method="post" action="/admin/abmelden">${csrf(ctx)}<button class="knopf klein">Abmelden</button></form>`}</div></header>
<main class="breite block">${ctx.url.searchParams.has('ok') && h`<div class="meldung" role="status">Gespeichert.</div>`}<h1 class="mittel">${titel}</h1>${inhalt}</main></body></html>`;

const csrf = (ctx) => h`<input type="hidden" name="csrf" value="${ctx.sitzung.csrf}">`;
const fehlerbox = (fehler) => fehler.length > 0 && h`<div class="meldung fehler" role="alert">${fehler.map((f) => h`<p>${f}</p>`)}</div>`;
const eingabe = (name, label, wert, attr = '') => h`<label class="feld">${label}<input name="${name}" value="${wert ?? ''}" ${raw(attr)}></label>`;
const auswahl = (name, label, optionen, wert) => h`<label class="feld">${label}<select name="${name}">${optionen.map(([k, n]) => h`<option value="${k}"${String(k) === String(wert ?? '') && raw(' selected')}>${n}</option>`)}</select></label>`;
const flaeche = (name, label, wert, zeilen, max = 5000) => h`<label class="feld">${label}<textarea name="${name}" rows="${zeilen}" maxlength="${max}">${wert ?? ''}</textarea></label>`;
const haken = (name, label, an) => h`<label class="haken"><input type="checkbox" name="${name}" value="1"${an && raw(' checked')}><span>${label}</span></label>`;
const loeschen = (ctx, pfad, frage) => h`<form method="post" action="${pfad}" data-frage="${frage}">${csrf(ctx)}<button class="knopf klein gefahr">Löschen</button></form>`;
const seite = (html, status = 200) => ({ html, status });
const zu = (ort, kopf) => ({ ort, kopf });

// ---------- Anmeldung ----------
const anmeldeseite = (ctx, fehler = [], status = 200) => seite(rahmen(ctx, 'Anmelden', h`<form method="post" action="/admin/anmelden" class="formular schmal">${fehlerbox(fehler)}
${eingabe('benutzer', 'Benutzername', '', 'required autocomplete="username" autofocus')}${eingabe('passwort', 'Passwort', '', 'type="password" required autocomplete="current-password"')}<button class="knopf voll">Anmelden</button></form>`), status);

const cookie = (ctx, wert, sekunden) => ({ 'set-cookie': `sitzung=${wert}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${sekunden}${ctx.https ? '; Secure' : ''}` });

export async function anmelden(ctx) {
  if (!ctx.grenzen.anmeldung(ctx.ip)) return anmeldeseite(ctx, ['Zu viele Versuche. Bitte in 15 Minuten noch einmal.'], 429);
  const { benutzer = '', passwort = '' } = ctx.form;
  const admin = ctx.db.admin(benutzer.trim());
  if (!(await pruefePasswort(passwort.slice(0, 200), admin?.passwort))) return anmeldeseite(ctx, ['Benutzername oder Passwort ist falsch.'], 401);
  const token = zufall();
  ctx.db.neueSitzung({ token: fingerabdruck(token), admin_id: admin.id, csrf: zufall(), ablauf: Date.now() + SITZUNG_MS });
  return zu('/admin', cookie(ctx, token, SITZUNG_MS / 1000));
}
const abmelden = (ctx) => { ctx.db.loescheSitzung(fingerabdruck(ctx.token)); return zu('/admin', cookie(ctx, '', 0)); };
export const anmeldung = (ctx) => (ctx.sitzung ? zu('/admin') : anmeldeseite(ctx));

// ---------- Übersicht und Nachrichten ----------
function uebersicht(ctx) {
  const { db } = ctx;
  const luecken = fehlend(db.einstellungen());
  const yachten = db.alleYachten();
  const offen = yachten.map((y) => ({ y, n: Object.keys(YACHTFELDER).filter((k) => !y[k]).length + (y.quellen ? 0 : 1) })).filter((e) => e.n).sort((a, b) => b.n - a.n);
  return seite(rahmen(ctx, 'Übersicht', h`
${luecken.length > 0 && h`<div class="meldung fehler"><b>Impressum unvollständig.</b> Es fehlen: ${luecken.join(', ')}. <a href="/admin/einstellungen">Jetzt ausfüllen</a></div>`}
<dl class="auswahl"><div><dt>Neue Nachrichten</dt><dd class="gross"><a href="/admin/nachrichten">${db.offeneNachrichten()}</a></dd></div><div><dt>Yachten</dt><dd class="gross"><a href="/admin/yachten">${yachten.length}</a></dd></div><div><dt>Werften</dt><dd class="gross"><a href="/admin/werften">${db.werften().length}</a></dd></div></dl>
<h2>Offene Felder</h2><div class="zeilen">${offen.map(({ y, n }) => h`<a href="/admin/yachten/${y.id}"><strong>${y.name}</strong><span>${n} ohne Angabe</span><em>Bearbeiten →</em></a>`)}</div>`, ''));
}

function nachrichten(ctx) {
  const erledigt = ctx.url.searchParams.get('ansicht') === 'erledigt';
  const liste = ctx.db.nachrichten(erledigt);
  return seite(rahmen(ctx, 'Nachrichten', h`<div class="chips"><a class="chip" href="/admin/nachrichten"${!erledigt && raw(' aria-current="true"')}>Offen</a><a class="chip" href="/admin/nachrichten?ansicht=erledigt"${erledigt && raw(' aria-current="true"')}>Erledigt</a></div>
${liste.length === 0 && h`<p>${erledigt ? 'Noch nichts erledigt.' : 'Keine offenen Nachrichten.'}</p>`}
${liste.map((n) => h`<article class="nachricht"><header><b>${n.thema}</b><span>${n.name || 'Ohne Namen'} · <a href="mailto:${encodeURIComponent(n.email).replace('%40', '@')}?subject=${encodeURIComponent('Ihre Nachricht an Speer-Yachts')}">${n.email}</a></span><span>${zeitpunkt(n.zeit)}${n.yacht && ` · ${n.yacht}`}</span></header><p>${n.text}</p>
<div class="reihe"><form method="post" action="/admin/nachrichten/${n.id}/status">${csrf(ctx)}<input type="hidden" name="erledigt" value="${erledigt ? 0 : 1}"><button class="knopf klein">${erledigt ? 'Wieder öffnen' : 'Erledigt'}</button></form>${loeschen(ctx, `/admin/nachrichten/${n.id}/loeschen`, 'Nachricht endgültig löschen?')}</div></article>`)}`, 'nachrichten'));
}
const nachrichtStatus = (ctx) => { ctx.db.setzeErledigt(Number(ctx.params[0]), ctx.form.erledigt === '1'); return zu('/admin/nachrichten'); };
const nachrichtLoeschen = (ctx) => { ctx.db.loescheNachricht(Number(ctx.params[0])); return zu('/admin/nachrichten'); };

// ---------- Yachten ----------
const yachtliste = (ctx) => seite(rahmen(ctx, 'Yachten', h`<a class="knopf voll" href="/admin/yachten/neu">Neue Yacht</a>
<div class="zeilen">${ctx.db.alleYachten().map((y) => h`<a href="/admin/yachten/${y.id}"><strong>${y.name}</strong><span>${y.werft}</span><b class="akzent">${meter(y.laenge)}</b>${!y.sichtbar && h`<span>versteckt</span>`}<em>Bearbeiten →</em></a>`)}</div>`, 'yachten'));

function yachtformular(ctx, y, fehler = []) {
  const werften = ctx.db.werften();
  if (!werften.length) return seite(rahmen(ctx, 'Neue Yacht', h`<p>Lege zuerst eine <a href="/admin/werften/neu">Werft</a> an.</p>`, 'yachten'));
  return seite(rahmen(ctx, y.id ? `${y.name} bearbeiten` : 'Neue Yacht', h`${fehlerbox(fehler)}
<form method="post" action="/admin/yachten/${y.id ?? 'neu'}" class="formular">${csrf(ctx)}
<div class="paar">${eingabe('name', 'Name', y.name, 'required maxlength="120"')}${auswahl('werft_id', 'Werft', werften.map((w) => [w.id, w.name]), y.werft_id)}
${eingabe('laenge', 'Länge über alles in m', y.laenge, 'required inputmode="decimal"')}${auswahl('profil', 'Silhouette', Object.entries(PROFILE).map(([k, p]) => [k, p.name]), y.profil)}
${auswahl('antriebsart', 'Antriebsgruppe für den Filter', [['', 'unbekannt'], ...Object.entries(ANTRIEBSARTEN)], y.antriebsart)}
${Object.entries(YACHTFELDER).map(([k, n]) => eingabe(k, n, y[k], 'maxlength="300" placeholder="[offen]"'))}</div>
${flaeche('energie', 'Energiesystem (Text)', y.energie, 4)}
${flaeche('energiedaten', 'Energiedaten, je Zeile „Bezeichnung: Wert“', y.energiedaten, 4)}
${flaeche('quellen', 'Quellen, eine je Zeile, gern mit Link', y.quellen, 5)}
${haken('hervorgehoben', 'Im Index hervorheben', y.hervorgehoben)}${haken('sichtbar', 'Auf der Website zeigen', y.sichtbar)}
<p><small>Leere Felder erscheinen öffentlich als [offen]. Änderungen an den Daten stehen automatisch im Datenblatt unter „Änderungen“.</small></p>
<button class="knopf voll">Speichern</button></form>
${y.id && h`<div class="reihe">${y.sichtbar ? h`<a class="knopf klein" href="/yachten/${y.slug}">Auf der Website ansehen</a>` : null}${loeschen(ctx, `/admin/yachten/${y.id}/loeschen`, `${y.name} mit allen Änderungen endgültig löschen?`)}</div>`}`, 'yachten'), fehler.length ? 422 : 200);
}

const text = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);
function leseYacht(ctx) {
  const f = ctx.form;
  const y = { name: text(f.name, 120), werft_id: Number(f.werft_id), laenge: Number(text(f.laenge, 20).replace(',', '.')), antriebsart: text(f.antriebsart, 2), profil: text(f.profil, 20), hervorgehoben: f.hervorgehoben ? 1 : 0, sichtbar: f.sichtbar ? 1 : 0 };
  for (const k of Object.keys(YACHTFELDER)) y[k] = text(f[k], 300);
  for (const k of Object.keys(YACHTTEXTE)) y[k] = text(f[k], 5000);
  const fehler = [];
  if (!y.name) fehler.push('Der Name fehlt.');
  if (!(y.laenge >= 1 && y.laenge <= 500)) fehler.push('Die Länge muss zwischen 1 und 500 Metern liegen.');
  if (!ctx.db.werftNachId(y.werft_id || 0)) fehler.push('Diese Werft gibt es nicht.');
  if (!Object.hasOwn(PROFILE, y.profil)) fehler.push('Diese Silhouette gibt es nicht.');
  if (y.antriebsart && !Object.hasOwn(ANTRIEBSARTEN, y.antriebsart)) fehler.push('Diese Antriebsgruppe gibt es nicht.');
  return { y, fehler };
}
const yachtNeu = (ctx) => yachtformular(ctx, { sichtbar: 1 });
const yachtBearbeiten = (ctx) => { const y = ctx.db.yachtNachId(Number(ctx.params[0])); return y ? yachtformular(ctx, y) : null; };
function yachtAnlegen(ctx) {
  const { y, fehler } = leseYacht(ctx);
  return fehler.length ? yachtformular(ctx, y, fehler) : zu(`/admin/yachten/${ctx.db.neueYacht(y)}?ok`);
}
function yachtSpeichern(ctx) {
  const alt = ctx.db.yachtNachId(Number(ctx.params[0]));
  if (!alt) return null;
  const { y, fehler } = leseYacht(ctx);
  if (fehler.length) return yachtformular(ctx, { ...alt, ...y }, fehler);
  ctx.db.speichereYacht(alt.id, y);
  return zu(`/admin/yachten/${alt.id}?ok`);
}
const yachtLoeschen = (ctx) => { ctx.db.loescheYacht(Number(ctx.params[0])); return zu('/admin/yachten?ok'); };

// ---------- Werften ----------
const werftliste = (ctx) => seite(rahmen(ctx, 'Werften', h`<a class="knopf voll" href="/admin/werften/neu">Neue Werft</a>
<div class="zeilen">${ctx.db.werften().map((w) => h`<a href="/admin/werften/${w.id}"><strong>${w.name}</strong><span>${w.land}</span><span>${w.anzahl} im Index</span><em>Bearbeiten →</em></a>`)}</div>`, 'werften'));
const werftformular = (ctx, w, fehler = []) => seite(rahmen(ctx, w.id ? `${w.name} bearbeiten` : 'Neue Werft', h`${fehlerbox(fehler)}
<form method="post" action="/admin/werften/${w.id ?? 'neu'}" class="formular">${csrf(ctx)}<div class="paar">${eingabe('name', 'Name', w.name, 'required maxlength="120"')}${eingabe('land', 'Land', w.land, 'required maxlength="80"')}${eingabe('gegruendet', 'Gegründet', w.gegruendet, 'maxlength="80" placeholder="[offen]"')}${eingabe('standorte', 'Standorte', w.standorte, 'maxlength="300" placeholder="[offen]"')}</div>
${flaeche('beschreibung', 'Beschreibung', w.beschreibung, 4, 2000)}<button class="knopf voll">Speichern</button></form>
${w.id && (ctx.db.werftBelegt(w.id) ? h`<p><small>Löschen geht erst, wenn keine Yacht mehr zu dieser Werft gehört.</small></p>` : loeschen(ctx, `/admin/werften/${w.id}/loeschen`, `${w.name} endgültig löschen?`))}`, 'werften'), fehler.length ? 422 : 200);
function leseWerft(ctx) {
  const f = ctx.form;
  const w = { name: text(f.name, 120), land: text(f.land, 80), gegruendet: text(f.gegruendet, 80), standorte: text(f.standorte, 300), beschreibung: text(f.beschreibung, 2000) };
  return { w, fehler: [!w.name && 'Der Name fehlt.', !w.land && 'Das Land fehlt.'].filter(Boolean) };
}
const werftNeu = (ctx) => werftformular(ctx, {});
const werftBearbeiten = (ctx) => { const w = ctx.db.werftNachId(Number(ctx.params[0])); return w ? werftformular(ctx, w) : null; };
function werftAnlegen(ctx) {
  const { w, fehler } = leseWerft(ctx);
  return fehler.length ? werftformular(ctx, w, fehler) : zu(`/admin/werften/${ctx.db.neueWerft(w)}?ok`);
}
function werftSpeichern(ctx) {
  const alt = ctx.db.werftNachId(Number(ctx.params[0]));
  if (!alt) return null;
  const { w, fehler } = leseWerft(ctx);
  if (fehler.length) return werftformular(ctx, { ...alt, ...w }, fehler);
  ctx.db.speichereWerft(alt.id, w);
  return zu(`/admin/werften/${alt.id}?ok`);
}
function werftLoeschen(ctx) {
  const w = ctx.db.werftNachId(Number(ctx.params[0]));
  if (!w) return null;
  if (ctx.db.werftBelegt(w.id)) return werftformular(ctx, w, ['Zu dieser Werft gehören noch Yachten.']);
  ctx.db.loescheWerft(w.id);
  return zu('/admin/werften?ok');
}

// ---------- Einstellungen und Konto ----------
const einstellungen = (ctx) => {
  const e = ctx.db.einstellungen();
  return seite(rahmen(ctx, 'Impressum & Angaben', h`<p>Diese Angaben erscheinen in Impressum, Datenschutz und Kontakt. Lass beide Texte rechtlich prüfen, bevor du die Website bekannt machst.</p>
<form method="post" action="/admin/einstellungen" class="formular">${csrf(ctx)}<div class="paar">${Object.entries(EINSTELLUNGEN).map(([k, f]) => (f.auswahl ? auswahl(k, f.name, Object.entries(f.auswahl), e[k]) : eingabe(k, f.name + (f.pflicht ? ' *' : ''), e[k], `type="${f.typ ?? 'text'}" maxlength="300"`)))}</div><button class="knopf voll">Speichern</button></form>`, 'einstellungen'));
};
function einstellungenSpeichern(ctx) {
  const werte = Object.fromEntries(Object.keys(EINSTELLUNGEN).map((k) => [k, text(ctx.form[k], 300)]));
  ctx.db.speichereEinstellungen({ ...werte, stand: new Date().toISOString() });
  return zu('/admin/einstellungen?ok');
}

const konto = (ctx, fehler = []) => seite(rahmen(ctx, 'Konto & Sicherung', h`<h2>Passwort ändern</h2><form method="post" action="/admin/konto" class="formular schmal">${csrf(ctx)}${fehlerbox(fehler)}<input type="hidden" name="benutzer" autocomplete="username" value="${ctx.sitzung.benutzer}">
${eingabe('alt', 'Bisheriges Passwort', '', 'type="password" required autocomplete="current-password"')}${eingabe('neu', `Neues Passwort, mindestens ${MIN_PASSWORT} Zeichen`, '', `type="password" required minlength="${MIN_PASSWORT}" maxlength="200" autocomplete="new-password"`)}<button class="knopf voll">Passwort ändern</button><small>Danach meldest du dich neu an.</small></form>
<h2>Sicherung</h2><p>Der Server sichert die Datenbank jede Nacht und behält 14 Tage. Hier lädst du den aktuellen Stand als Datei herunter. Sie enthält auch die Nachrichten, bewahre sie also sicher auf.</p><a class="knopf" href="/admin/sicherung">Datenbank herunterladen</a>`, 'konto'), fehler.length ? 422 : 200);
async function passwortAendern(ctx) {
  if (!ctx.grenzen.anmeldung(ctx.ip)) return konto(ctx, ['Zu viele Versuche. Bitte in 15 Minuten noch einmal.']);
  const { alt = '', neu = '' } = ctx.form;
  if (neu.length < MIN_PASSWORT || neu.length > 200) return konto(ctx, [`Das neue Passwort braucht ${MIN_PASSWORT} bis 200 Zeichen.`]);
  if (!(await pruefePasswort(alt.slice(0, 200), ctx.db.admin(ctx.sitzung.benutzer).passwort))) return konto(ctx, ['Das bisherige Passwort ist falsch.']);
  ctx.db.setzeAdmin(ctx.sitzung.benutzer, await hashPasswort(neu));
  return zu('/admin/anmelden', cookie(ctx, '', 0));
}

export const ADMIN_ROUTEN = [
  ['GET', /^\/admin$/, uebersicht],
  ['POST', /^\/admin\/abmelden$/, abmelden],
  ['GET', /^\/admin\/nachrichten$/, nachrichten],
  ['POST', /^\/admin\/nachrichten\/(\d+)\/status$/, nachrichtStatus],
  ['POST', /^\/admin\/nachrichten\/(\d+)\/loeschen$/, nachrichtLoeschen],
  ['GET', /^\/admin\/yachten$/, yachtliste],
  ['GET', /^\/admin\/yachten\/neu$/, yachtNeu],
  ['POST', /^\/admin\/yachten\/neu$/, yachtAnlegen],
  ['GET', /^\/admin\/yachten\/(\d+)$/, yachtBearbeiten],
  ['POST', /^\/admin\/yachten\/(\d+)$/, yachtSpeichern],
  ['POST', /^\/admin\/yachten\/(\d+)\/loeschen$/, yachtLoeschen],
  ['GET', /^\/admin\/werften$/, werftliste],
  ['GET', /^\/admin\/werften\/neu$/, werftNeu],
  ['POST', /^\/admin\/werften\/neu$/, werftAnlegen],
  ['GET', /^\/admin\/werften\/(\d+)$/, werftBearbeiten],
  ['POST', /^\/admin\/werften\/(\d+)$/, werftSpeichern],
  ['POST', /^\/admin\/werften\/(\d+)\/loeschen$/, werftLoeschen],
  ['GET', /^\/admin\/einstellungen$/, einstellungen],
  ['POST', /^\/admin\/einstellungen$/, einstellungenSpeichern],
  ['GET', /^\/admin\/konto$/, (ctx) => konto(ctx)],
  ['POST', /^\/admin\/konto$/, passwortAendern],
];
