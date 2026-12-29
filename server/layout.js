import { h, raw } from './html.js';
const NAV = [['tinker', 'Tinker', '/tinker'], ['plan', 'Generalplan', '/tinker#plan'], ['technik', 'Technische Daten', '/tinker#technik'], ['stand', 'Projektstand', '/tinker#stand'], ['kontakt', 'Kontakt', '/kontakt']];

export const marke = h`<a class="marke" href="/"><img src="/static/img/logo.png" alt="" width="56" height="55"><span>SPEER<i>—</i>YACHTS</span></a>`;

export function seite({ titel, beschreibung, aktiv, inhalt, stand, noindex, bild, skript }) {
  return h`${raw('<!doctype html>')}
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titel ? `${titel} · Speer-Yachts` : 'Speer-Yachts · Motoryacht Tinker'}</title>
<meta name="description" content="${beschreibung ?? 'Ein Tag an Bord der Motoryacht Tinker, unserem eigenen 36-Meter-Entwurf: Renderings, Generalplan, zwei Varianten und Projektstand.'}">
${noindex && raw('<meta name="robots" content="noindex">')}
<link rel="icon" href="/static/img/icon.png">
<link rel="preload" href="/static/fonts/outfit-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/static/css/site.css">
${bild && raw('<link rel="stylesheet" href="/static/css/tinker.css">')}
<script src="/static/js/theme.js"></script>
<script src="/static/js/site.js" defer></script>
${skript && h`<script src="/static/js/${skript}.js" defer></script>`}
</head>
<body>
<a class="sprung" href="#inhalt">Zum Inhalt</a>
<header class="kopf"><div class="breite">
  ${marke}
  <nav aria-label="Hauptnavigation">${NAV.map(([id, name, ziel]) => h`<a href="${ziel}"${id === aktiv && raw(' aria-current="page"')}>${name}</a>`)}</nav>
  <button type="button" class="knopf klein" id="theme">Dunkel</button>
</div></header>
<main id="inhalt">${inhalt}</main>
<footer class="fuss dunkel"><div class="breite">
  <div><img src="/static/img/logo.png" alt="" width="72" height="70"><p>Motoryacht Tinker, ein eigener Entwurf von Speer-Yachts.</p>${stand && h`<small>Stand: ${stand}</small>`}</div>
  <nav aria-label="Tinker"><b>Tinker</b><a href="/tinker">Ein Tag an Bord</a><a href="/tinker#plan">Generalplan</a><a href="/tinker#technik">Technische Daten</a><a href="/tinker#stand">Projektstand</a></nav>
  <nav aria-label="Über"><b>Über</b><a href="/kontakt">Kontakt</a></nav>
  <nav aria-label="Rechtliches"><b>Rechtliches</b><a href="/impressum">Impressum</a><a href="/datenschutz">Datenschutz</a></nav>
</div><div class="breite zeile"><span>© ${new Date().getFullYear()} Speer-Yachts</span><span>Werte aus einem vereinfachten Rechenmodell, ohne Prüfung durch einen Schiffbauer</span></div></footer>
</body>
</html>`;
}
