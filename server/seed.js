// Startdaten für eine leere Datenbank. Danach wird alles im Admin-Bereich gepflegt.
export const WERFTEN = [
  { slug: 'feadship', name: 'Feadship', land: 'Niederlande', beschreibung: 'Niederländische Werft für Motoryachten über 50 Metern. Im Index mit zwei Yachten vertreten, darunter die einzige mit Wasserstoff an Bord.' },
  { slug: 'oceanco', name: 'Oceanco', land: 'Niederlande' },
  { slug: 'royal-huisman', name: 'Royal Huisman', land: 'Niederlande' },
  { slug: 'luerssen', name: 'Lürssen', land: 'Deutschland' },
  { slug: 'benetti', name: 'Benetti', land: 'Italien' },
  { slug: 'vard', name: 'Vard', land: 'Norwegen' },
  { slug: 'sunreef-yachts', name: 'Sunreef Yachts', land: 'Polen' },
];

export const YACHTEN = [
  {
    slug: 'breakthrough', name: 'Breakthrough', werft: 'feadship', laenge: 118.8, stapellauf: '2024', hervorgehoben: 1,
    antrieb: 'Wasserstoff-Brennstoffzelle + Batterie, Diesel-elektrisch', antriebsart: 'H2', typ: 'Motoryacht', profil: 'motor',
    energie: 'Flüssigwasserstoff wird an Bord gelagert und in Brennstoffzellen zu Strom gewandelt. Laut Werft reicht das für den Hotelbetrieb vor Anker; für lange Überfahrten bleibt ein Diesel-elektrischer Antrieb.',
    energiedaten: 'Speicher: Flüssigwasserstoff (LH₂), Menge [offen]\nWandler: Brennstoffzellen, Leistung [offen]\nEmissionsfrei vor Anker: bis zu [offen] Tage',
  },
  { slug: 'koru', name: 'Koru', werft: 'oceanco', laenge: 127, stapellauf: '2022', antrieb: 'Segel + Dieselmotoren', antriebsart: 'SL', typ: 'Segelyacht · Schoner', profil: 'sail' },
  { slug: 'rev-ocean', name: 'REV Ocean', werft: 'vard', laenge: 195, antrieb: 'Diesel-elektrisch + Batterie', antriebsart: 'DE', typ: 'Forschungs- & Expeditionsyacht', profil: 'research' },
  { slug: 'blue', name: 'Blue', werft: 'luerssen', laenge: 160, stapellauf: '2022', typ: 'Motoryacht', profil: 'motor' },
  { slug: 'viva', name: 'Viva', werft: 'feadship', laenge: 94, stapellauf: '2021', antrieb: 'Diesel-elektrisch (Hybrid)', antriebsart: 'DE', typ: 'Motoryacht', profil: 'motor' },
  { slug: 'lana', name: 'Lana', werft: 'benetti', laenge: 107.6, stapellauf: '2020', antrieb: 'Diesel-elektrisch', antriebsart: 'DE', typ: 'Motoryacht', profil: 'motor' },
  { slug: 'sea-eagle-ii', name: 'Sea Eagle II', werft: 'royal-huisman', laenge: 81, stapellauf: '2020', antrieb: 'Segel + Dieselmotor', antriebsart: 'SL', typ: 'Segelyacht · Schoner', profil: 'sail' },
  { slug: 'sunreef-80-eco', name: 'Sunreef 80 Eco', werft: 'sunreef-yachts', laenge: 24, antrieb: 'Solar-elektrisch', antriebsart: 'PV', typ: 'Katamaran', profil: 'cat' },
];
