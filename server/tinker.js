import { readFileSync } from 'node:fs';
import { h, raw, meter, zahl } from './html.js';
import { seite, silhouette, lineal, buehne } from './layout.js';

// Unser eigener Entwurf. Er steht nicht im Index (nichts ohne Stapellauf), lässt sich aber überall danebenstellen.
// Das Profil ist die Seitenansicht aus dem Generalplan, ab Wasserlinie.
export const TINKER = {
  id: 'tinker', slug: 'tinker', name: 'Tinker', werft: 'Speer-Yachts, eigener Entwurf', laenge: 36.4, entwurf: true,
  profil: { r: 0.186, d: 'M0 100 L0 97 L3.8 97 L3.8 90 Q4.6 67.4 11 67.4 L46.9 67.4 L46.9 33.5 L42 1 L66.7 1 L71.6 21 L78.7 21 L76.5 34 L81.4 54 L87.5 54 L87.5 67.4 L100 67.4 L98.3 100Z' },
  typ: 'Motoryacht, Entwurf in zwei Varianten', stapellauf: 'Entwurf, nicht gebaut', antrieb: 'A: 3 × 1.939 kW, B: 2 × 560 kW', breite: '7,5 m', tiefgang: 'A: 2,06 m, B: 2,38 m', bruttoraumzahl: '',
  geschwindigkeit: 'A: 30,7 kn, B: 16,1 kn', reichweite: 'A: 2.280 sm, B: 2.100 sm bei 10 kn', gaeste_crew: '8 / 4', design: 'Speer-Yachts',
};

const [TAG, SCHLUSS] = readFileSync(new URL('./tinker.html', import.meta.url), 'utf8').split('<!-- MASSSTAB -->').map(raw);

export function tinker({ db }) {
  const yachten = db.yachten();
  const skala = buehne(yachten);
  const naechste = yachten.toSorted((a, b) => Math.abs(a.laenge - TINKER.laenge) - Math.abs(b.laenge - TINKER.laenge))[0];
  return seite({
    titel: 'Motoryacht Tinker', aktiv: 'tinker', bild: true, skript: 'tinker',
    beschreibung: 'Ein Tag an Bord der Motoryacht Tinker, ein 36-Meter-Entwurf von Speer-Yachts: Renderings, Generalplan und technische Daten in zwei Varianten.',
    inhalt: h`<div class="tinker">${TAG}
${yachten.length > 0 && h`<div class="massstab dunkel"><h3>Neben den Großen</h3>
  <p>Tinker im selben Maßstab wie die ${yachten.length} Yachten im Index, von ${zahl(yachten.at(-1).laenge)} bis ${meter(yachten[0].laenge)}.</p>
  <div class="buehne flotte">${yachten.filter((y) => y.laenge > TINKER.laenge).map((y, i) => silhouette(y.laenge, y.profil, skala, '', '', `--tiefe:${14 + i * 5}%`))}${silhouette(TINKER.laenge, TINKER.profil, skala, 'an')}</div>
  <div class="wasser"></div>${lineal(skala)}
  <div class="reihe"><a class="knopf voll" href="/vergleich?y=tinker&amp;y=${naechste.slug}">Tinker vergleichen</a><a class="knopf" href="/katalog">Zum Katalog</a></div></div>`}
${SCHLUSS}</div>`,
  });
}
