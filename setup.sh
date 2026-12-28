#!/usr/bin/env bash
# Speer-Yachts auf einem Ubuntu-Server einrichten oder aktualisieren (20.04, 22.04, 24.04; x86 und ARM).
#
#   sudo bash setup.sh                          fragt nach der Domain
#   sudo bash setup.sh --domain example.de      ohne Rückfrage
#   sudo bash setup.sh --ohne-domain            Adresse aus der Server-IP, trotzdem mit HTTPS (sslip.io)
#   sudo bash setup.sh --nur-http               ohne HTTPS, nur zum Ausprobieren
#
# Danach holt sich der Server alle 2 Minuten selbst den neuesten Stand aus dem Repository.
# Das Skript kann beliebig oft laufen. Daten und Passwort bleiben dabei erhalten.
set -Eeuo pipefail

QUELLE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BASIS=/opt/speeryachts
DATEN=/var/lib/speeryachts
SICHERUNG=/var/backups/speeryachts
UMGEBUNG=/etc/speeryachts.env
NODE_REIHE=latest-v24.x
STANDARD_REPO=https://github.com/KeinWasserfurKenia/speeryachts

info()   { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
warnung(){ printf '\033[33m    Achtung: %s\033[0m\n' "$*"; }
abbruch(){ printf '\033[31mFehler: %s\033[0m\n' "$*" >&2; exit 1; }
trap 'printf "\033[31mAbgebrochen in Zeile %s. Nach dem Beheben einfach noch einmal starten.\033[0m\n" "$LINENO" >&2' ERR

# ---------- Aufruf prüfen ----------
DOMAIN='' MODUS=''
while (($#)); do
  case "$1" in
    --domain) DOMAIN="${2:-}"; MODUS=domain; shift 2 || abbruch '--domain braucht einen Namen.' ;;
    --ohne-domain) MODUS=ip; shift ;;
    --nur-http) MODUS=http; shift ;;
    *) abbruch "Unbekannte Option: $1" ;;
  esac
done
[[ $EUID -eq 0 ]] || abbruch 'Bitte mit sudo starten: sudo bash setup.sh'
[[ -f "$QUELLE/server/index.js" ]] || abbruch 'setup.sh muss im Projektordner liegen.'
command -v apt-get >/dev/null || abbruch 'Dieses Skript braucht Ubuntu oder Debian.'
case "$(uname -m)" in
  x86_64) ARCH=x64 ;;
  aarch64) ARCH=arm64 ;;
  *) abbruch "Prozessor $(uname -m) wird nicht unterstützt." ;;
esac

# ---------- Grundlagen ----------
if (( $(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo) < 2000 )) && [[ -z "$(swapon --show --noheadings)" ]] && [[ ! -e /swapfile ]]; then
  info 'Wenig Arbeitsspeicher: 2 GB Auslagerungsdatei anlegen'
  if fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile; then
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
  else
    rm -f /swapfile; warnung 'Auslagerungsdatei nicht möglich, es geht ohne weiter.'
  fi
fi

info 'Pakete installieren'
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a
APT=(apt-get -o DPkg::Lock::Timeout=300 -qq)
"${APT[@]}" update
"${APT[@]}" install -y ca-certificates curl git gnupg xz-utils iptables >/dev/null

# ---------- Adresse ----------
# Gespeicherte Antwort eines früheren Laufs wiederverwenden.
if [[ -z $MODUS && -f $UMGEBUNG ]]; then
  MODUS="$(sed -n 's/^SETUP_MODUS=//p' "$UMGEBUNG")"
  DOMAIN="$(sed -n 's/^SETUP_DOMAIN=//p' "$UMGEBUNG")"
fi
if [[ -z $MODUS ]]; then
  [[ -t 0 ]] || abbruch 'Bitte --domain, --ohne-domain oder --nur-http angeben.'
  read -rp $'\nDeine Domain (z. B. speer-yachts.de), oder Enter, wenn du noch keine hast: ' DOMAIN
  [[ -n $DOMAIN ]] && MODUS=domain || MODUS=ip
fi

IP="${SPEER_IP:-$(curl -4fsS --max-time 15 https://api.ipify.org || true)}"
[[ $IP =~ ^[0-9]+(\.[0-9]+){3}$ ]] || abbruch 'Die öffentliche IP-Adresse ließ sich nicht ermitteln.'
case "$MODUS" in
  domain)
    DOMAIN="${DOMAIN,,}"; DOMAIN="${DOMAIN#http*://}"; DOMAIN="${DOMAIN%%/*}"
    [[ $DOMAIN =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$ ]] || abbruch "Das ist keine gültige Domain: $DOMAIN"
    NAME="$DOMAIN"; BASE_URL="https://$DOMAIN"
    [[ "$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}')" == "$IP" ]] || warnung "$DOMAIN zeigt noch nicht auf $IP. Lege beim Domain-Anbieter einen A-Eintrag an, dann kommt das HTTPS-Zertifikat von selbst." ;;
  ip) DOMAIN=''; NAME="${IP//./-}.sslip.io"; BASE_URL="https://$NAME" ;;
  http) DOMAIN=''; NAME=':80'; BASE_URL="http://$IP" ;;
  *) abbruch "Unbekannter Modus in $UMGEBUNG: $MODUS" ;;
esac

# ---------- Node.js ----------
info 'Node.js einrichten'
mkdir -p "$BASIS"
TEMP="$(mktemp -d)"; trap 'rm -rf "$TEMP"' EXIT
curl -fsS --retry 3 "https://nodejs.org/dist/$NODE_REIHE/SHASUMS256.txt" -o "$TEMP/summen"
ARCHIV="$(awk -v a="-linux-$ARCH.tar.xz" 'index($2, a) {print $2}' "$TEMP/summen")"
VERSION="${ARCHIV%"-linux-$ARCH.tar.xz"}"; VERSION="${VERSION#node-}"
[[ -n $VERSION ]] || abbruch 'Node.js-Version nicht gefunden.'
if [[ "$("$BASIS/node/bin/node" --version 2>/dev/null || true)" != "$VERSION" ]]; then
  curl -fsS --retry 3 "https://nodejs.org/dist/$NODE_REIHE/$ARCHIV" -o "$TEMP/$ARCHIV"
  (cd "$TEMP" && grep " $ARCHIV\$" summen | sha256sum -c --quiet) || abbruch 'Die Prüfsumme von Node.js stimmt nicht.'
  rm -rf "$BASIS/node.neu"; mkdir "$BASIS/node.neu"
  tar -xJf "$TEMP/$ARCHIV" -C "$BASIS/node.neu" --strip-components=1 --no-same-owner
  rm -rf "$BASIS/node"; mv "$BASIS/node.neu" "$BASIS/node"
fi
echo "    Node.js $VERSION"

# ---------- Website ----------
info 'Website installieren'
id speeryachts >/dev/null 2>&1 || useradd --system --home-dir "$DATEN" --shell /usr/sbin/nologin speeryachts
install -d -o speeryachts -g speeryachts -m 750 "$DATEN" "$SICHERUNG"
cat > "$UMGEBUNG" <<EOF
# Von setup.sh geschrieben. Änderungen gehen beim nächsten Lauf verloren.
NODE_ENV=production
PORT=3000
DB_PATH=$DATEN/speeryachts.db
BASE_URL=$BASE_URL
SETUP_MODUS=$MODUS
SETUP_DOMAIN=$DOMAIN
EOF
chmod 644 "$UMGEBUNG"

install -m 644 "$QUELLE"/deploy/speeryachts*.{service,timer} /etc/systemd/system/
install -m 755 "$QUELLE/deploy/speeryachts" /usr/local/bin/speeryachts
systemctl daemon-reload

install -d -m 755 "$BASIS/bin" "$BASIS/update"
install -m 755 "$QUELLE"/deploy/{ausrollen,aktualisieren} "$BASIS/bin/"
systemctl enable --quiet speeryachts.service
"$BASIS/bin/ausrollen" "$QUELLE" || abbruch 'Die Website startet nicht. Die Meldungen stehen oben.'
systemctl enable --quiet --now speeryachts-sicherung.timer
ZUGANG="$(speeryachts einrichten)"

# ---------- Automatisches Update ----------
info 'Automatisches Update einrichten'
BESITZER="$(stat -c %U "$QUELLE")"
im_repo() { runuser -u "$BESITZER" -- git -C "$QUELLE" "$@" 2>/dev/null || true; }
REPO="$(im_repo config --get remote.origin.url | sed -E 's#^(https://)[^/@]*@#\1#')"
[[ $REPO == https://* ]] || REPO="$STANDARD_REPO"
echo "$REPO" > "$BASIS/update/repo"
im_repo rev-parse HEAD > "$BASIS/update/stand"
(cd "$QUELLE" && cat setup.sh deploy/* | sha256sum) > "$BASIS/update/einrichtung"
rm -f "$BASIS/update/fehlgeschlagen" "$BASIS/update/setup-noetig"
if [[ -e $BASIS/update/aus ]]; then echo '    Ist ausgeschaltet. Einschalten: sudo speeryachts auto an'
elif GIT_TERMINAL_PROMPT=0 timeout 60 git ls-remote "$REPO" HEAD >/dev/null 2>&1; then
  systemctl enable --quiet speeryachts-update.timer; systemctl restart speeryachts-update.timer
  echo "    Alle 2 Minuten aus $REPO"
else
  systemctl disable --quiet --now speeryachts-update.timer 2>/dev/null || true
  warnung "$REPO ist ohne Anmeldung nicht lesbar. Das automatische Update braucht ein öffentliches Repository und bleibt aus."
fi

# ---------- Caddy: HTTPS und Weiterleitung ----------
info 'Caddy (Webserver mit automatischem HTTPS) einrichten'
if ! command -v caddy >/dev/null; then
  curl -fsS --retry 3 https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -fsS --retry 3 https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o /etc/apt/sources.list.d/caddy-stable.list
  chmod 644 /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
  "${APT[@]}" update
  "${APT[@]}" install -y caddy >/dev/null
fi
MARKE='# Von Speer-Yachts setup.sh geschrieben'
if [[ -f /etc/caddy/Caddyfile ]] && ! grep -qF "$MARKE" /etc/caddy/Caddyfile; then
  cp -n /etc/caddy/Caddyfile /etc/caddy/Caddyfile.vor-speeryachts 2>/dev/null || true
fi
{
  echo "$MARKE"
  printf '%s {\n\tencode zstd gzip\n\treverse_proxy 127.0.0.1:3000\n}\n' "$NAME"
  if [[ $MODUS == domain && "$(getent ahostsv4 "www.$DOMAIN" | awk 'NR==1{print $1}')" == "$IP" ]]; then
    printf 'www.%s {\n\tredir https://%s{uri} permanent\n}\n' "$DOMAIN" "$DOMAIN"
  fi
} > "$TEMP/Caddyfile"
caddy validate --adapter caddyfile --config "$TEMP/Caddyfile" >/dev/null 2>&1 || abbruch 'Die Caddy-Konfiguration ist ungültig.'
install -m 644 "$TEMP/Caddyfile" /etc/caddy/Caddyfile
systemctl enable --quiet caddy
systemctl restart caddy

# ---------- Firewall ----------
# Oracles Ubuntu sperrt alles außer SSH mit iptables. Die Freigaben müssen vor der REJECT-Regel stehen.
info 'Ports 80 und 443 freigeben'
if [[ "$(ufw status 2>/dev/null || true)" == *'Status: active'* ]]; then
  ufw allow 80/tcp >/dev/null; ufw allow 443 >/dev/null
else
  freigeben() { # Programm, Protokoll, Port
    "$1" -C INPUT -p "$2" --dport "$3" -j ACCEPT 2>/dev/null && return
    local zeile
    zeile="$("$1" -L INPUT --line-numbers -n | awk '$2=="REJECT"||$2=="DROP"{print $1; exit}')"
    if [[ -n $zeile ]]; then "$1" -I INPUT "$zeile" -p "$2" --dport "$3" -j ACCEPT
    else "$1" -A INPUT -p "$2" --dport "$3" -j ACCEPT; fi
  }
  for programm in iptables ip6tables; do
    "$programm" -L INPUT -n >/dev/null 2>&1 || continue
    freigeben "$programm" tcp 80; freigeben "$programm" tcp 443; freigeben "$programm" udp 443
  done
  # Dauerhaft speichern, falls der Server seine Regeln beim Start aus Dateien lädt (bei Oracle der Fall).
  if [[ -f /etc/iptables/rules.v4 ]]; then iptables-save > /etc/iptables/rules.v4; fi
  if [[ -f /etc/iptables/rules.v6 ]]; then ip6tables-save > /etc/iptables/rules.v6; fi
fi

# ---------- Ergebnis ----------
info 'Erreichbarkeit prüfen'
erreichbar=nein
for _ in $(seq "${SPEER_VERSUCHE:-20}"); do
  if curl -fsS --max-time 10 "$BASE_URL/healthz" >/dev/null 2>&1; then erreichbar=ja; break; fi
  sleep 3
done
if [[ $erreichbar == ja ]]; then
  printf '\n\033[32mFertig! Speer-Yachts läuft: %s\033[0m\n' "$BASE_URL"
else
  printf '\n\033[33mInstalliert, aber %s antwortet von hier aus noch nicht.\033[0m\n' "$BASE_URL"
  cat <<EOF
    Fast immer fehlt die Freigabe in der Oracle-Konsole:
      Networking > Virtual Cloud Networks > dein VCN > Subnet > Security List > Add Ingress Rules
      Source CIDR 0.0.0.0/0, IP Protocol TCP, Destination Port Range 80,443
    Danach dauert das HTTPS-Zertifikat noch ein bis zwei Minuten. Prüfen: speeryachts status
EOF
fi
echo "Verwaltung: $BASE_URL/admin"
if [[ -n $ZUGANG ]]; then printf '%s\n\033[1mJetzt notieren, das Passwort wird nicht noch einmal angezeigt.\033[0m\n' "$ZUGANG"
else echo 'Benutzer und Passwort sind unverändert. Neues Passwort: sudo speeryachts passwort'; fi
if [[ $MODUS == http ]]; then warnung 'Ohne HTTPS geht dein Passwort unverschlüsselt durchs Netz. Nur zum Testen verwenden.'; fi
