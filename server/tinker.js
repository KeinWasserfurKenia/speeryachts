import { readFileSync } from 'node:fs';
import { raw } from './html.js';
import { seite } from './layout.js';

// Unser eigener Entwurf, vorerst die einzige Yacht auf der Website.
export const TINKER = {
  id: 'tinker', slug: 'tinker', name: 'Tinker', werft: 'Speer-Yachts, eigener Entwurf', laenge: 36.4, entwurf: true,
  profil: { r: 0.186, d: 'M0 100 L0 97 L3.8 97 L3.8 90 Q4.6 67.4 11 67.4 L46.9 67.4 L46.9 33.5 L42 1 L66.7 1 L71.6 21 L78.7 21 L76.5 34 L81.4 54 L87.5 54 L87.5 67.4 L100 67.4 L98.3 100Z' },
  typ: 'Motoryacht, Halbgleiter aus Aluminium', stapellauf: 'Entwurf, nicht gebaut', antrieb: '3 × 1.939 kW', breite: '7,5 m', tiefgang: '2,06 m', bruttoraumzahl: '',
  geschwindigkeit: '30,7 kn', reichweite: '2.280 sm bei 10 kn', gaeste_crew: '8 / 4', design: 'Speer-Yachts',
};

const TAG = raw(readFileSync(new URL('./tinker.html', import.meta.url), 'utf8'));

export function tinker() {
  return seite({
    titel: 'Motoryacht Tinker', aktiv: 'tinker', bild: true, skript: 'tinker',
    beschreibung: 'Ein Tag an Bord der Motoryacht Tinker, ein 36-Meter-Entwurf von Speer-Yachts: Renderings, Generalplan, technische Daten der Varianten A und B und Projektstand.',
    inhalt: raw(`<div class="tinker">${TAG}</div>`),
  });
}
