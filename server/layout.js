import { h, raw } from './html.js';
import { PROFILE } from './db.js';

const NAV = [['katalog', 'Katalog'], ['werften', 'Werften'], ['vergleich', 'Vergleich'], ['tinker', 'Tinker'], ['methode', 'Methode'], ['kontakt', 'Kontakt']];

export const marke = h`<a class="marke" href="/"><img src="/static/img/logo.png" alt="" width="56" height="55"><span>SPEER<i>—</i>YACHTS</span></a>`;

export function seite({ titel, beschreibung, aktiv, inhalt, stand, noindex }) {
  return h`${raw('<!doctype html>')}
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titel ? `${titel} · Speer-Yachts` : 'Speer-Yachts · Die modernsten Yachten im selben Maßstab'}</title>
<meta name="description" content="${beschreibung ?? 'Speer-Yachts zeichnet die modernsten Yachten der Welt auf dieselbe Wasserlinie, alle im selben Maßstab.'}">
${noindex && raw('<meta name="robots" content="noindex">')}
<link rel="icon" href="/static/img/icon.png">
<link rel="preload" href="/static/fonts/archivo-latin-wdth-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/static/css/site.css">
<script src="/static/js/theme.js"></script>
<script src="/static/js/site.js" defer></script>
</head>
<body>
<a class="sprung" href="#inhalt">Zum Inhalt</a>
<header class="kopf"><div class="breite">
  ${marke}
  <nav aria-label="Hauptnavigation">${NAV.map(([id, name]) => h`<a href="/${id}"${id === aktiv && raw(' aria-current="page"')}>${name}</a>`)}</nav>
  <button type="button" class="knopf klein" id="theme">Dunkel</button>
</div></header>
<main id="inhalt">${inhalt}</main>
<footer class="fuss"><div class="breite">
  <div><img src="/static/img/logo.png" alt="" width="72" height="70"><p>Die modernsten Yachten, alle im selben Maßstab.</p>${stand && h`<small>Stand: ${stand}</small>`}</div>
  <nav aria-label="Index"><b>Index</b><a href="/katalog">Katalog</a><a href="/werften">Werften</a><a href="/vergleich">Vergleich</a></nav>
  <nav aria-label="Über"><b>Über</b><a href="/tinker">Motoryacht Tinker</a><a href="/methode">Methode</a><a href="/kontakt">Kontakt und Quellen</a></nav>
  <nav aria-label="Rechtliches"><b>Rechtliches</b><a href="/impressum">Impressum</a><a href="/datenschutz">Datenschutz</a></nav>
</div><div class="breite zeile"><span>© ${new Date().getFullYear()} Speer-Yachts</span><span>Profile schematisch, Längen maßstäblich · Werte ohne Quelle stehen als [offen]</span></div></footer>
</body>
</html>`;
}

// Silhouette in echtem Maßstab: Breite in Prozent der Bühne, Höhe folgt aus dem Profil.
export const silhouette = (laenge, profil, skala, klasse = '', attr = '', stil = '') =>
  h`<svg class="sil ${klasse}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style="width:${((laenge / skala) * 100).toFixed(2)}%;aspect-ratio:${(1 / PROFILE[profil].r).toFixed(3)};${stil}" ${raw(attr)}><path d="${PROFILE[profil].d}"/></svg>`;

export function lineal(skala, rechts) {
  const schritt = skala > 120 ? 25 : skala > 50 ? 10 : 5;
  const marken = [];
  for (let m = 0; m < skala * 0.96; m += schritt) marken.push(m);
  return h`<div class="lineal${rechts && ' rechts'}" aria-hidden="true">${marken.map((m) => h`<span style="${rechts ? 'right' : 'left'}:${((m / skala) * 100).toFixed(2)}%">${m} m</span>`)}</div>`;
}

// Gemeinsame Bühnenbreite aller Seiten: 200 m, bei längeren Yachten entsprechend mehr.
export const buehne = (yachten) => Math.max(200, ...yachten.map((y) => Math.ceil((y.laenge * 1.02) / 25) * 25));
