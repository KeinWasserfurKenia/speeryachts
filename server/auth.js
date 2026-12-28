import { randomBytes, scrypt, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const kdf = promisify(scrypt);
const PARAMETER = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const MIN_PASSWORT = 12;

export async function hashPasswort(passwort) {
  const salz = randomBytes(16);
  return `${salz.toString('base64')}:${(await kdf(passwort, salz, 32, PARAMETER)).toString('base64')}`;
}

const ATTRAPPE = `${Buffer.alloc(16).toString('base64')}:${Buffer.alloc(32).toString('base64')}`;
// Ohne Hash wird trotzdem gerechnet, damit die Antwortzeit nicht verrät, ob es den Benutzer gibt.
export async function pruefePasswort(passwort, gespeichert) {
  const [salz, soll] = (gespeichert ?? ATTRAPPE).split(':').map((t) => Buffer.from(t, 'base64'));
  return timingSafeEqual(await kdf(passwort, salz, 32, PARAMETER), soll) && !!gespeichert;
}

export const zufall = () => randomBytes(32).toString('base64url');
export const fingerabdruck = (token) => createHash('sha256').update(token).digest('hex');
export const gleich = (a, b) => timingSafeEqual(Buffer.from(fingerabdruck(String(a))), Buffer.from(fingerabdruck(String(b))));

// Höchstens `max` Versuche je Schlüssel im Zeitfenster. Nur im Arbeitsspeicher, nichts wird gespeichert.
export function begrenzer(max, fensterMs) {
  const zaehler = new Map();
  return (schluessel) => {
    const t = Date.now();
    if (zaehler.size > 5000) for (const [k, e] of zaehler) if (e.ende < t) zaehler.delete(k);
    let e = zaehler.get(schluessel);
    if (!e || e.ende < t) zaehler.set(schluessel, (e = { n: 0, ende: t + fensterMs }));
    return ++e.n <= max;
  };
}
