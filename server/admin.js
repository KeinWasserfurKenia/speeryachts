import { h, raw, zeitpunkt } from './html.js';
import { EINSTELLUNGEN, fehlend } from './legal.js';
import { hashPasswort, pruefePasswort, zufall, fingerabdruck, MIN_PASSWORT } from './auth.js';

const SITZUNG_MS = 7 * 24 * 60 * 60 * 1000;
const NAV = [['', 'Übersicht'], ['nachrichten', 'Nachrichten'], ['einstellungen', 'Impressum & Angaben'], ['konto', 'Konto & Sicherung']];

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
  const neu = db.offeneNachrichten();
  return seite(rahmen(ctx, 'Übersicht', h`
${luecken.length > 0 && h`<div class="meldung fehler"><b>Impressum unvollständig.</b> Es fehlen: ${luecken.join(', ')}. <a href="/admin/einstellungen">Jetzt ausfüllen</a></div>`}
<dl class="auswahl"><div><dt>Neue Nachrichten</dt><dd class="gross"><a href="/admin/nachrichten">${neu}</a></dd></div><div><dt>Erledigte Nachrichten</dt><dd class="gross"><a href="/admin/nachrichten?ansicht=erledigt">${db.nachrichten(true).length}</a></dd></div></dl>
<h2>Website</h2><p>Auf der Website steht die Motoryacht Tinker mit beiden Varianten. Texte und Bilder der Tinker-Seite kommen aus dem Repository, nicht aus der Datenbank.</p>
<div class="zeilen">${[['/', 'Startseite'], ['/tinker', 'Tinker: Ein Tag an Bord'], ['/tinker#stand', 'Projektstand'], ['/kontakt', 'Kontakt'], ['/impressum', 'Impressum'], ['/datenschutz', 'Datenschutz']].map(([ziel, name]) => h`<a href="${ziel}"><strong>${name}</strong><span>${ziel}</span><em>Ansehen →</em></a>`)}</div>`, ''));
}

function nachrichten(ctx) {
  const erledigt = ctx.url.searchParams.get('ansicht') === 'erledigt';
  const liste = ctx.db.nachrichten(erledigt);
  return seite(rahmen(ctx, 'Nachrichten', h`<div class="chips"><a class="chip" href="/admin/nachrichten"${!erledigt && raw(' aria-current="true"')}>Offen</a><a class="chip" href="/admin/nachrichten?ansicht=erledigt"${erledigt && raw(' aria-current="true"')}>Erledigt</a></div>
${liste.length === 0 && h`<p>${erledigt ? 'Noch nichts erledigt.' : 'Keine offenen Nachrichten.'}</p>`}
${liste.map((n) => h`<article class="nachricht"><header><b>${n.thema}</b><span>${n.name || 'Ohne Namen'} · <a href="mailto:${encodeURIComponent(n.email).replace('%40', '@')}?subject=${encodeURIComponent('Ihre Nachricht an Speer-Yachts')}">${n.email}</a></span><span>${zeitpunkt(n.zeit)}</span></header><p>${n.text}</p>
<div class="reihe"><form method="post" action="/admin/nachrichten/${n.id}/status">${csrf(ctx)}<input type="hidden" name="erledigt" value="${erledigt ? 0 : 1}"><button class="knopf klein">${erledigt ? 'Wieder öffnen' : 'Erledigt'}</button></form>${loeschen(ctx, `/admin/nachrichten/${n.id}/loeschen`, 'Nachricht endgültig löschen?')}</div></article>`)}`, 'nachrichten'));
}
const nachrichtStatus = (ctx) => { ctx.db.setzeErledigt(Number(ctx.params[0]), ctx.form.erledigt === '1'); return zu('/admin/nachrichten'); };
const nachrichtLoeschen = (ctx) => { ctx.db.loescheNachricht(Number(ctx.params[0])); return zu('/admin/nachrichten'); };

const text = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);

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
  ['GET', /^\/admin\/einstellungen$/, einstellungen],
  ['POST', /^\/admin\/einstellungen$/, einstellungenSpeichern],
  ['GET', /^\/admin\/konto$/, (ctx) => konto(ctx)],
  ['POST', /^\/admin\/konto$/, passwortAendern],
];
