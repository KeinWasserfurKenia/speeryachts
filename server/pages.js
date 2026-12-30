import { h, raw, datum } from './html.js';
import { seite } from './layout.js';
import { THEMEN } from './db.js';

// Kapitel der Tinker-Seite: Nummer, Uhrzeit, Name, Bild
const STUNDEN = [[1, '07:30', 'Brücke', 'bridge'], [4, '13:00', 'Pool', 'pool'], [5, '16:00', 'Rundgang', 'salon'], [6, '18:45', 'Heck', 'stern'], [7, '19:50', 'Skylounge', 'skylounge'], [9, '23:00', 'Kabine', 'master']];
const FAKTEN = [['36,4 m', 'Länge über alles'], ['7,5 m', 'Breite des Rumpfs'], ['3', 'Decks, eine Wendeltreppe'], ['8 + 4', 'Gäste und Crew']];
const VARIANTEN = [
  ['A', 'Halbgleiter', 'Aluminium, flacher Boden, scharfe Kimmkante und drei Propeller: gebaut, um sich aus dem Wasser zu heben. Alternativ mit Wasserstrahlantrieb, dann bis etwa 32,5 kn.', [['30,7 kn', 'Höchstgeschwindigkeit'], ['430 sm', 'Reichweite Marschfahrt'], ['4 m', 'Poolbreite']]],
  ['B', 'Verdränger', 'Stahlrumpf mit tieferem V, zwei großen Propellern und 30 t Ballast im Kiel: ruhig, sparsam und weit.', [['16,1 kn', 'Höchstgeschwindigkeit'], ['1.140 sm', 'Reichweite Marschfahrt'], ['6 m', 'Poolbreite']]],
];

export function start() {
  return seite({
    bild: true,
    inhalt: h`
<section class="full dawn start">
  <img src="/static/tinker/A/hero.jpg" alt="Die Motoryacht Tinker im ersten Morgenlicht auf ruhiger See" width="1920" height="1080" fetchpriority="high">
  <div class="txt"><div class="wrap"><h1>Willkommen an Bord</h1><p>Motoryacht Tinker, unser eigener Entwurf: 36,4 Meter, drei Decks, ein Pool auf dem Achterdeck, in zwei Varianten.</p><div class="reihe"><a class="knopf voll" href="/tinker">Den Tag an Bord erleben</a><a class="knopf" href="/tinker#plan">Generalplan</a></div></div></div>
</section>
<section class="stunden" aria-labelledby="stunden"><div class="breite">
  <h2 id="stunden">Vom ersten Licht bis in die Nacht</h2>
  <div class="luken">${STUNDEN.map(([nr, zeit, name, bild]) => h`<a class="port" href="/tinker#s${nr}"><img src="/static/tinker/A/${bild}.jpg" alt="" loading="lazy"><span><small>${zeit}</small>${name}</span></a>`)}</div>
</div></section>
<section class="breite block" aria-label="Maße"><div class="fakten">${FAKTEN.map(([w, k]) => h`<div><b>${w}</b><span>${k}</span></div>`)}</div></section>
<section class="breite block" aria-labelledby="varianten">
  <div class="kopfzeile"><h2 id="varianten">Zwei Varianten</h2><small>Beide mit 7,5 m Rumpfbreite, beide stabil nach IMO IS-Code 2008</small></div>
  <div class="varianten">${VARIANTEN.map(([id, name, text, werte]) => h`<a class="variante" href="/tinker#s3"><img src="/static/tinker/${id}/hull.webp" alt="Rumpf von Variante ${id} von schräg unten" loading="lazy"><div><h3><i>${id}</i> ${name}</h3><p>${text}</p><dl>${werte.map(([w, k]) => h`<div><dt>${k}</dt><dd>${w}</dd></div>`)}</dl></div></a>`)}</div>
  <p class="klein">Alle Werte stammen aus einem vereinfachten Rechenmodell und ersetzen keine Prüfung durch einen Schiffbauer. <a href="/tinker#technik">Alle technischen Daten</a> · <a href="/tinker#stand">Projektstand</a></p>
</section>
<section class="full nacht">
  <img src="/static/tinker/A/night.jpg" alt="Tinker nachts vor Anker mit leuchtendem Pool und warmen Fenstern" width="1920" height="1080" loading="lazy">
  <div class="txt"><div class="wrap"><h2>Vor Anker</h2><p>Den Generalplan Deck für Deck öffnen, zwischen Halbgleiter und Verdränger wechseln und unter die Wasserlinie tauchen: Das geht alles an Bord.</p><div class="reihe"><a class="knopf voll" href="/tinker#s8">An Bord gehen</a><a class="knopf" href="/tinker#plan">Generalplan</a></div></div></div>
</section>`,
  });
}

export const pruefsatz = (e) => `Wir melden uns ${e.frist ? `innerhalb von ${e.frist} Werktagen` : 'so bald wie möglich'}.`;

export function kontakt({ db, url }, werte = {}, fehler = []) {
  const e = db.einstellungen();
  const gesendet = url.searchParams.has('gesendet') && !fehler.length;
  const thema = Number(werte.thema ?? 0);
  const wege = [['E-Mail', e.email], ['Post', [e.name, e.strasse, e.ort].filter(Boolean).join(', ')], ['Presse', e.presse_email]].filter(([, v]) => v);
  return seite({
    titel: 'Kontakt', aktiv: 'kontakt', stand: datum(db.stand()),
    inhalt: h`<section class="breite block spalten">
  <div class="titel"><h1>Kontakt</h1><p>Sie interessieren sich für Tinker, möchten den Entwurf als Werft oder Schiffbauer begleiten oder darüber berichten? Schreiben Sie uns.</p>
  ${wege.length > 0 && h`<dl class="blatt">${wege.map(([k, v]) => h`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>`}</div>
  <div class="weit">${gesendet
    ? h`<div class="meldung" role="status"><h2>Danke für Ihre Nachricht.</h2><p>Ihre Nachricht ist angekommen. ${pruefsatz(e)}</p><a class="knopf" href="/kontakt">Weitere Nachricht</a></div>`
    : h`<form method="post" action="/kontakt" class="formular">
    ${fehler.length > 0 && h`<div class="meldung fehler" role="alert">${fehler.map((f) => h`<p>${f}</p>`)}</div>`}
    <fieldset><legend>Anliegen</legend><div class="chips">${THEMEN.map((t, i) => h`<label class="chip"><input type="radio" name="thema" value="${i}"${i === thema && raw(' checked')}>${t}</label>`)}</div></fieldset>
    <div class="paar"><label class="feld">Name<input name="name" autocomplete="name" maxlength="120" value="${werte.name ?? ''}"></label><label class="feld">E-Mail<input type="email" name="email" required autocomplete="email" maxlength="200" value="${werte.email ?? ''}"></label></div>
    <label class="feld">Nachricht<textarea name="text" required rows="6" maxlength="5000" placeholder="Ihre Nachricht">${werte.text ?? ''}</textarea></label>
    <label class="falle" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
    <label class="haken"><input type="checkbox" name="einwilligung" value="1" required><span>Ich habe die <a href="/datenschutz">Datenschutzerklärung</a> gelesen und bin einverstanden, dass meine Angaben zur Bearbeitung gespeichert werden.</span></label>
    <button class="knopf voll">Nachricht senden</button></form>`}</div>
</section>`,
  });
}

export const fehlerseite = (titel, text) => seite({ titel, noindex: true, inhalt: h`<section class="breite block titel"><h1>${titel}</h1><p>${text}</p><div class="reihe"><a class="knopf voll" href="/">Zur Startseite</a></div></section>` });
