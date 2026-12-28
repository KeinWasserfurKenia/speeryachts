#!/usr/bin/env node
// Werkzeug für die Kommandozeile:
//   node bin/admin.js passwort            neues Zufallspasswort für "admin" setzen und anzeigen
//   node bin/admin.js einrichten          dasselbe, aber nur wenn es noch keinen Admin gibt
//   node bin/admin.js sichern <ordner>    Datenbank sichern, die letzten 14 Tage bleiben
import { mkdirSync, readdirSync, rmSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { openDb } from '../server/db.js';
import { hashPasswort } from '../server/auth.js';

const [befehl, ordner] = process.argv.slice(2);
if (!['passwort', 'einrichten', 'sichern'].includes(befehl) || (befehl === 'sichern' && !ordner)) {
  console.error('Aufruf: node bin/admin.js passwort | einrichten | sichern <ordner>');
  process.exit(2);
}
const db = openDb(process.env.DB_PATH ?? 'data/speeryachts.db');

if (befehl === 'sichern') {
  mkdirSync(ordner, { recursive: true });
  const ziel = join(ordner, `speeryachts-${new Date().toISOString().slice(0, 10)}.db`);
  rmSync(`${ziel}.neu`, { force: true });
  db.sichern(`${ziel}.neu`);
  renameSync(`${ziel}.neu`, ziel);
  for (const alt of readdirSync(ordner).filter((f) => /^speeryachts-\d{4}-\d\d-\d\d\.db$/.test(f)).sort().slice(0, -14)) rmSync(join(ordner, alt));
  console.log(`Gesichert: ${ziel}`);
} else if (befehl === 'passwort' || !db.adminVorhanden()) {
  const passwort = randomBytes(12).toString('base64url');
  db.setzeAdmin('admin', await hashPasswort(passwort));
  console.log(`Benutzer: admin\nPasswort: ${passwort}`);
}
db.close();
