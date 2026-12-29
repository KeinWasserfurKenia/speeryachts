# Speer-Yachts

Die Website der Motoryacht Tinker, des eigenen Entwurfs von Speer-Yachts, mit Datenbank und Admin-Bereich. Vorerst steht nur Tinker auf der Website, mit beiden Varianten A (Halbgleiter) und B (Verdränger).
Ein einziger Befehl richtet alles auf einem Ubuntu-Server ein.

## Server bei Oracle einrichten

### 1. Server anlegen

In der Oracle-Konsole unter **Compute > Instances > Create instance**:

- **Image:** Canonical Ubuntu 24.04. Geht das nicht, 22.04 oder 20.04. Die normale Version ist angenehmer als „Minimal“.
- **Shape:** `VM.Standard.E2.1.Micro` reicht aus. Ampere (ARM) funktioniert auch.
- **Public IPv4 address:** muss eingeschaltet sein.
- **SSH key:** den privaten Schlüssel herunterladen und gut aufheben.

### 2. Ports öffnen

**Networking > Virtual Cloud Networks > dein VCN > Subnet > Security List > Add Ingress Rules**:

| Feld | Wert |
| --- | --- |
| Source CIDR | `0.0.0.0/0` |
| IP Protocol | TCP |
| Destination Port Range | `80,443` |

Die Firewall auf dem Server selbst stellt das Skript ein.

### 3. Auf den Server verbinden

```bash
ssh -i pfad/zum/schluessel ubuntu@DEINE-IP
```

### 4. Einrichten

```bash
sudo apt-get update && sudo apt-get install -y git
git clone https://github.com/KeinWasserfurKenia/speeryachts
cd speeryachts
sudo bash setup.sh
```

Das Skript fragt nur nach der Domain. Ohne Domain einfach Enter drücken: Dann bekommt die Website eine Adresse aus der IP,
zum Beispiel `https://203-0-113-7.sslip.io`, ebenfalls mit HTTPS. Am Ende stehen Adresse, Benutzer und Passwort auf dem Bildschirm.

**Eigene Domain:** Beim Domain-Anbieter einen A-Eintrag auf die Server-IP setzen, dann `sudo bash setup.sh --domain deine-domain.de`.
Das geht auch nachträglich.

### 5. Vor der Veröffentlichung

Impressum und Datenschutz sind vorausgefüllt. Unter `/admin` bei **Impressum & Angaben** lassen sie sich ändern. Beide Texte rechtlich prüfen lassen.
Fehlt eine Pflichtangabe, steht dort ein Platzhalter in eckigen Klammern.

## Aktualisieren

Der Server schaut alle 2 Minuten nach, ob es auf dem Standard-Branch dieses Repositorys einen neuen Commit gibt, und spielt ihn ein.
Vorher sichert er die Datenbank und startet die neue Version zur Probe. Startet sie nicht, bleibt die bisherige online.

- Wer in den Standard-Branch schreiben darf, ändert damit die Live-Website. Vergib Schreibrechte entsprechend sparsam.
- Das Update braucht ein öffentliches Repository. Trage deshalb nie Passwörter oder Schlüssel ins Repository ein.
- Änderungen an `setup.sh` und `deploy/` laufen als root und kommen aus Sicherheitsgründen nicht automatisch.
  Dafür einmal: `cd ~/speeryachts && git pull && sudo bash setup.sh`

## Verwalten

`/admin` bietet:

- **Nachrichten** aus dem Kontaktformular lesen, beantworten, abhaken, löschen
- **Yachten** und **Werften** anlegen, ändern, verstecken, löschen. Sie erscheinen derzeit nicht auf der Website; die Daten bleiben für später erhalten.
- **Impressum & Angaben** für die Rechtstexte und den Kontakt
- **Konto & Sicherung:** Passwort ändern, Datenbank herunterladen

Auf dem Server:

```bash
sudo speeryachts passwort                  # Passwort vergessen? Neues erzeugen
sudo speeryachts aktualisieren             # nicht auf die 2 Minuten warten
sudo speeryachts auto aus                  # automatisches Update ausschalten (auto an: wieder ein)
sudo speeryachts status                    # Version, und läuft alles?
sudo speeryachts log                       # Meldungen mitlesen
sudo speeryachts sichern                   # jetzt sichern (sonst jede Nacht)
sudo speeryachts wiederherstellen <datei>  # Sicherung aus /var/backups/speeryachts zurückspielen
```

Die Sicherungen liegen auf demselben Server. Lade ab und zu eine über den Admin-Bereich herunter.

## Lokal entwickeln

Braucht nur Node.js ab 22.13, keine weiteren Pakete.

```bash
node bin/admin.js passwort   # legt die Datenbank an und zeigt den Zugang
npm run dev                  # http://localhost:3000
npm test
```

| Ordner | Inhalt |
| --- | --- |
| `server/` | Webserver, Seiten, Admin-Bereich, Datenbank (SQLite) |
| `public/` | CSS, JavaScript, Schriften, Bilder |
| `bin/admin.js` | Passwort setzen, Datenbank sichern |
| `setup.sh`, `deploy/` | Einrichtung auf dem Server (systemd, Caddy, Firewall, Sicherung, Update) |

Die früheren Seiten Katalog, Werften, Vergleich und Methode leiten zur Startseite weiter; die JSON-Schnittstelle ist abgeschaltet.

Schriften: Outfit und WindSong unter der SIL Open Font License, siehe `public/fonts/`.
