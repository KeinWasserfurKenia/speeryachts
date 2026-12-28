import { h, datum } from './html.js';
import { seite } from './layout.js';

// Felder für Impressum und Datenschutz. Pflichtfelder steuern den Platzhalter-Hinweis auf den Seiten.
export const EINSTELLUNGEN = {
  name: { name: 'Name / Firma', pflicht: true },
  strasse: { name: 'Straße und Hausnummer', pflicht: true },
  ort: { name: 'PLZ und Ort', pflicht: true },
  land: { name: 'Land', pflicht: true },
  email: { name: 'E-Mail', pflicht: true, typ: 'email' },
  telefon: { name: 'Telefon' },
  presse_email: { name: 'Presse-E-Mail', typ: 'email' },
  recht: { name: 'Impressum nach dem Recht von', auswahl: { de: 'Deutschland', at: 'Österreich' } },
  vertretung: { name: 'Vertretungsberechtigt (nur bei Firmen)' },
  register: { name: 'Register und Nummer (falls vorhanden)' },
  ust_id: { name: 'Umsatzsteuer-ID (falls vorhanden)' },
  hoster: { name: 'Hosting-Anbieter und Sitz', pflicht: true },
  behoerde: { name: 'Zuständige Datenschutzbehörde', pflicht: true },
  frist: { name: 'Bearbeitungsfrist für Hinweise in Werktagen', typ: 'number' },
};
export const fehlend = (e) => Object.entries(EINSTELLUNGEN).filter(([k, f]) => f.pflicht && !e[k]).map(([, f]) => f.name);

const recht = (titel, einleitung, db, abschnitte) => {
  const e = db.einstellungen();
  return seite({
    titel, stand: datum(db.stand()),
    inhalt: h`<section class="breite block spalten rechtlich">
  <div class="titel"><h1>${titel}</h1><p>${einleitung}</p>
    ${fehlend(e).length > 0 && h`<div class="meldung fehler" role="note"><b>Platzhalter.</b> Angaben in eckigen Klammern fehlen noch.</div>`}
    <nav aria-label="Abschnitte">${abschnitte.map(([t], i) => h`<a href="#abs-${i + 1}">${String(i + 1).padStart(2, '0')}  ${t}</a>`)}</nav></div>
  <div class="weit">${abschnitte.map(([t, ...texte], i) => h`<div class="paragraf" id="abs-${i + 1}"><h2><i>${String(i + 1).padStart(2, '0')}</i>${t}</h2>${texte.filter(Boolean).map((p) => h`<p>${p}</p>`)}</div>`)}
    ${e.stand && h`<small>Stand: ${datum(e.stand)}</small>`}</div>
</section>`,
  });
};

const feld = (e, k) => e[k] || `[${EINSTELLUNGEN[k].name}]`;
const anschrift = (e) => `${feld(e, 'strasse')}, ${feld(e, 'ort')}, ${feld(e, 'land')}`;

export function impressum({ db }) {
  const e = db.einstellungen();
  const at = e.recht === 'at';
  return recht('Impressum', 'Anbieterkennzeichnung für Speer-Yachts.', db, [
    [at ? 'Angaben gemäß § 5 ECG und § 25 MedienG' : 'Angaben gemäß § 5 DDG', feld(e, 'name'), anschrift(e)],
    ['Kontakt', `E-Mail: ${feld(e, 'email')}`, e.telefon && `Telefon: ${e.telefon}`],
    ...(e.vertretung || e.register || e.ust_id ? [['Vertretung und Register', e.vertretung && `Vertretungsberechtigt: ${e.vertretung}`, e.register && `Registereintrag: ${e.register}`, e.ust_id && `Umsatzsteuer-ID: ${e.ust_id}`]] : []),
    [at ? 'Medieninhaber und Blattlinie' : 'Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV', `${feld(e, 'name')}, ${anschrift(e)}`, at && 'Speer-Yachts informiert über moderne Yachten und vergleicht sie im selben Maßstab.'],
    ['Haftung für Inhalte', 'Die Daten im Index sind sorgfältig recherchiert. Für Vollständigkeit und Aktualität übernehmen wir keine Gewähr; Felder ohne belastbare Quelle sind als [offen] markiert.'],
    ['Haftung für Links', 'Verlinkte Quellen liegen außerhalb unseres Einflusses. Für deren Inhalte ist der jeweilige Anbieter verantwortlich. Bei Hinweisen auf Rechtsverletzungen entfernen wir Links umgehend.'],
    ['Urheberrecht', 'Texte, Silhouetten und Gestaltung von Speer-Yachts unterliegen dem Urheberrecht. Werftnamen und Yachtnamen gehören ihren jeweiligen Inhabern.'],
    ['Bildnachweise', 'Silhouetten: eigene schematische Zeichnungen.', 'Motoryacht Tinker: eigener Entwurf in Tinkercad, eigene Renderings mit Blender.', 'Schriften: Archivo, Outfit und WindSong, SIL Open Font License 1.1.'],
  ]);
}

export function datenschutz({ db }) {
  const e = db.einstellungen();
  return recht('Datenschutz', 'Welche Daten beim Besuch von Speer-Yachts verarbeitet werden, wozu und mit welchen Rechten.', db, [
    ['Verantwortlicher', `${feld(e, 'name')}, ${anschrift(e)}, ${feld(e, 'email')}`],
    ['Hosting', `Die Website läuft auf einem eigenen Server bei: ${feld(e, 'hoster')}. Grundlage ist Art. 6 Abs. 1 lit. f DSGVO (sicherer Betrieb der Website).`],
    ['Aufruf der Website', 'Beim Aufruf wird Ihre IP-Adresse technisch verarbeitet, um die Seite auszuliefern. Wir führen kein Zugriffsprotokoll.', 'Zum Schutz vor Missbrauch zählen wir abgeschickte Formulare je IP-Adresse. Diese Zähler liegen nur im Arbeitsspeicher und werden nicht dauerhaft gespeichert.'],
    ['Kontaktformular', 'Angaben aus dem Kontaktformular (Name, E-Mail, Nachricht) verarbeiten wir zur Bearbeitung Ihrer Anfrage auf Grundlage von Art. 6 Abs. 1 lit. a und b DSGVO. Wir löschen sie nach Abschluss, sofern keine Aufbewahrungspflicht besteht. In Sicherungskopien können sie danach noch bis zu 14 Tage enthalten sein.'],
    ['Cookies und Statistik', 'Für Besucher setzen wir keine Cookies und keine Statistik- oder Werbedienste ein. Ihre Wahl der hellen oder dunklen Ansicht und der Tinker-Variante speichert Ihr Browser lokal auf Ihrem Gerät; sie wird nicht an uns übertragen.', 'Nur bei der Anmeldung im Verwaltungsbereich wird ein technisch notwendiges Sitzungs-Cookie gesetzt.'],
    ['Schriftarten', 'Alle Schriften werden vom eigenen Server geladen. Dabei werden keine Daten an Dritte übertragen.'],
    ['Ihre Rechte', 'Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch (Art. 15–21 DSGVO) sowie auf Widerruf einer Einwilligung mit Wirkung für die Zukunft.'],
    ['Beschwerderecht', `Sie können sich bei einer Datenschutz-Aufsichtsbehörde beschweren, insbesondere in dem Mitgliedstaat Ihres Aufenthalts. Zuständig für uns: ${feld(e, 'behoerde')}.`],
  ]);
}
