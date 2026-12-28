import { h, raw, wert, zahl, meter, datum, OFFEN } from './html.js';
import { seite, silhouette, lineal, buehne } from './layout.js';
import { TINKER } from './tinker.js';
import { YACHTFELDER, ANTRIEBSARTEN, THEMEN } from './db.js';

const ZAHLWORT = ['Keine', 'Eine', 'Beide', 'Alle drei', 'Alle vier', 'Alle fünf', 'Alle sechs', 'Alle sieben', 'Alle acht', 'Alle neun', 'Alle zehn', 'Alle elf', 'Alle zwölf'];
const yachtzahl = (n) => `${n} ${n === 1 ? 'Yacht' : 'Yachten'}`;
// Kapitel der Tinker-Seite: Nummer, Uhrzeit, Name, Bild
const STUNDEN = [[1, '07:30', 'Brücke', 'bridge'], [4, '13:00', 'Pool', 'pool'], [5, '16:00', 'Rundgang', 'salon'], [6, '18:45', 'Heck', 'stern'], [7, '19:50', 'Skylounge', 'skylounge'], [9, '23:00', 'Kabine', 'master']];
const antrieb = (y) => h`<span>${wert(y.antrieb)}</span>`;

export function start({ db }) {
  const yachten = db.yachten();
  const skala = buehne(yachten);
  const wahl = yachten.find((y) => y.hervorgehoben) ?? yachten[0];
  const kleinste = yachten.at(-1);
  const eng = yachten.length > 10;
  if (!wahl) return seite({ inhalt: h`<section class="breite block"><h1>Der Index ist noch leer.</h1></section>` });
  return seite({
    stand: datum(db.stand()), bild: true,
    inhalt: h`
<section class="full dawn start">
  <img src="/static/tinker/A/hero.jpg" alt="Die Motoryacht Tinker im ersten Morgenlicht auf ruhiger See" width="1920" height="1080" fetchpriority="high">
  <div class="txt"><div class="wrap"><h1>Willkommen an Bord</h1><p>Motoryacht Tinker, unser eigener Entwurf: 36,4 Meter, drei Decks, ein Pool auf dem Achterdeck. Daneben die modernsten Yachten der Welt, alle im selben Maßstab.</p><div class="reihe"><a class="knopf voll" href="/tinker">Den Tag an Bord erleben</a><a class="knopf" href="#massstab">Yachten vergleichen</a></div></div></div>
</section>
<section class="stunden" aria-labelledby="stunden"><div class="breite">
  <h2 id="stunden">Vom ersten Licht bis in die Nacht</h2>
  <div class="luken">${STUNDEN.map(([nr, zeit, name, bild]) => h`<a class="port" href="/tinker#s${nr}"><img src="/static/tinker/A/${bild}.jpg" alt="" loading="lazy"><span><small>${zeit}</small>${name}</span></a>`)}</div>
</div></section>
<section class="breite auftakt" id="massstab">
  <h2>Von ${zahl(kleinste.laenge)} bis ${zahl(yachten[0].laenge)} Metern.<br><span>${ZAHLWORT[yachten.length] ?? `Alle ${yachten.length}`} im selben Maßstab.</span></h2>
  <div>
    <p>Speer-Yachts zeichnet jede Yacht im Index auf dieselbe Wasserlinie. Gestrichelt liegt Tinker daneben. Tragen Sie eine andere Länge ein, wird daraus Ihre Yacht.</p>
    <div class="reihe"><label class="feld">Ihre Yacht anlegen (Länge in m)<input type="number" min="5" max="${skala}" step="0.1" value="${TINKER.laenge}" data-meine data-tinker="${TINKER.laenge}"></label><a class="knopf voll" href="/katalog">Index öffnen</a></div>
  </div>
</section>
<section class="breite" aria-label="Alle Yachten übereinander">
  <div class="buehne flotte" data-skala="${skala}">
    ${yachten.map((y, i) => silhouette(y.laenge, y.profil, skala, y.id === wahl.id ? 'an' : '', `data-id="${y.id}"`, `--tiefe:${Math.round(18 + (72 * i) / yachten.length)}%`))}
    ${silhouette(TINKER.laenge, TINKER.profil, skala, 'meine', 'data-meine-form')}
    <span class="meine-text" data-meine-text style="margin-bottom:${((TINKER.laenge / skala) * 19).toFixed(2)}%">Tinker · ${meter(TINKER.laenge)}</span>
  </div>
  <div class="wasser"></div>
  ${lineal(skala)}
  <div class="buge${eng && ' liste'}">${yachten.toReversed().map((y, i) => h`<a href="/yachten/${y.slug}" data-wahl="${y.id}" data-name="${y.name}" data-laenge="${meter(y.laenge)}" data-werft="${y.werft} · ${y.stapellauf || OFFEN}" data-verhaeltnis="${zahl(y.laenge / kleinste.laenge)}× so lang wie die kleinste im Index"${y.id === wahl.id && raw(' aria-current="true"')} style="${y.laenge / skala > 0.86 ? `right:${(100 - (y.laenge / skala) * 100).toFixed(2)}%` : `left:${((y.laenge / skala) * 100).toFixed(2)}%`};top:${i % 2 ? 34 : 2}px">${y.name} <b>${meter(y.laenge)}</b></a>`)}</div>
  <dl class="auswahl" aria-live="polite">
    <div><dt>Ausgewählt</dt><dd class="gross" data-aus="name">${wahl.name}</dd></div>
    <div><dt>Länge über alles</dt><dd class="gross akzent" data-aus="laenge">${meter(wahl.laenge)}</dd></div>
    <div><dt>Werft · Jahr</dt><dd data-aus="werft">${wahl.werft} · ${wahl.stapellauf || OFFEN}</dd></div>
    <div><dt>Im Verhältnis</dt><dd data-aus="verhaeltnis">${zahl(wahl.laenge / kleinste.laenge)}× so lang wie die kleinste im Index</dd></div>
    <div><a class="knopf" data-aus-link href="/yachten/${wahl.slug}">Datenblatt</a></div>
  </dl>
</section>
<section class="breite block">
  <div class="kopfzeile"><h2>Rangliste nach Länge</h2><small>Profile schematisch, Längen maßstäblich</small></div>
  <ol class="rang">${yachten.map((y, i) => h`<li><a href="/yachten/${y.slug}"><span class="platz">${i + 1}</span><strong>${y.name}</strong><span>${y.werft}</span><span class="balken"><i style="width:${((y.laenge / yachten[0].laenge) * 100).toFixed(1)}%"></i></span><b>${meter(y.laenge)}</b></a></li>`)}</ol>
</section>
<section class="full nacht">
  <img src="/static/tinker/A/night.jpg" alt="Tinker nachts vor Anker mit leuchtendem Pool und warmen Fenstern" width="1920" height="1080" loading="lazy">
  <div class="txt"><div class="wrap"><h2>Vor Anker</h2><p>Den Generalplan Deck für Deck öffnen, zwischen Halbgleiter und Verdränger wechseln und unter die Wasserlinie tauchen: Das geht alles an Bord.</p><div class="reihe"><a class="knopf voll" href="/tinker#s8">An Bord gehen</a><a class="knopf" href="/tinker#plan">Generalplan</a></div></div></div>
</section>`,
  });
}

export function katalog({ db, url }) {
  const alle = db.yachten();
  const werften = db.werften().filter((w) => w.anzahl);
  const f = { werft: url.searchParams.get('werft') ?? '', antrieb: url.searchParams.get('antrieb') ?? '', sort: url.searchParams.get('sort') === 'laenge' ? 'laenge' : '' };
  const link = (neu) => {
    const q = new URLSearchParams(Object.entries({ ...f, ...neu }).filter(([, v]) => v)).toString();
    return `/katalog${q && `?${q}`}`;
  };
  const chip = (name, neu) => {
    const an = Object.entries(neu).every(([k, v]) => f[k] === v);
    return h`<a class="chip" href="${link(neu)}"${an && raw(' aria-current="true"')}>${name}</a>`;
  };
  const liste = alle.filter((y) => (!f.werft || y.werft_slug === f.werft) && (!f.antrieb || y.antriebsart === f.antrieb));
  const skala = buehne(alle);
  const gruppen = f.sort
    ? [{ name: 'Alle Werften, nach Länge', meta: 'längste zuerst', yachten: liste }]
    : werften.map((w) => ({ name: w.name, slug: w.slug, yachten: liste.filter((y) => y.werft_slug === w.slug) })).map((g) => ({ ...g, meta: `${g.yachten[0]?.werft_land} · ${yachtzahl(g.yachten.length)}` }));
  return seite({
    titel: 'Katalog', aktiv: 'katalog', stand: datum(db.stand()),
    inhalt: h`
<section class="breite block kopfzeile">
  <div class="titel"><small class="oben">Index · Stand ${datum(db.stand())}</small><h1>Katalog</h1><p>${yachtzahl(alle.length)} von ${werften.length} ${werften.length === 1 ? 'Werft' : 'Werften'}. Jede Silhouette ist im selben Maßstab gezeichnet, sortiert nach Hersteller oder nach Länge.</p></div>
  <div class="umschalter" role="group" aria-label="Sortierung">${chip('Nach Werft', { sort: '' })}${chip('Nach Länge', { sort: 'laenge' })}</div>
</section>
<section class="breite filter">
  <div role="group" aria-label="Werft filtern">${chip('Alle Werften', { werft: '' })}${werften.map((w) => chip(w.name, { werft: w.slug }))}</div>
  <div role="group" aria-label="Antrieb filtern"><span>Antrieb</span>${chip('Alle', { antrieb: '' })}${Object.entries(ANTRIEBSARTEN).map(([k, n]) => chip(n, { antrieb: k }))}<span class="rechts">${liste.length} von ${yachtzahl(alle.length)}</span></div>
</section>
<section class="breite block ohne-oben">
  <div class="zweispaltig"><div>${lineal(skala)}</div><small>Raster 25 m · Profile schematisch</small></div>
  ${liste.length === 0 && h`<p class="leer">Keine Yacht passt zu dieser Auswahl. <a class="knopf klein" href="/katalog">Filter zurücksetzen</a></p>`}
  ${gruppen.filter((g) => g.yachten.length).map((g) => h`
  <div class="gruppe"><h2>${g.name}</h2><span>${g.meta}</span>${g.slug && h`<a href="/werften/${g.slug}">Werftseite →</a>`}</div>
  ${g.yachten.map((y) => yachtzeile(y, skala))}`)}
</section>`,
  });
}

const yachtzeile = (y, skala) => h`<article class="zweispaltig yachtzeile">
  <div><div class="buehne">${silhouette(y.laenge, y.profil, skala, y.hervorgehoben ? 'an' : '')}</div><div class="wasser"></div></div>
  <div><h3><a href="/yachten/${y.slug}">${y.name} →</a></h3><p><b class="akzent">${meter(y.laenge)}</b> · ${wert(y.stapellauf)}</p><p>${wert(y.typ)}</p><p>${antrieb(y)}</p></div>
</article>`;

const quelle = (q) => {
  const url = q.match(/https?:\/\/[^\s<>"]+/)?.[0];
  if (!url) return h`<li>${q}</li>`;
  const [vor, nach] = q.split(url);
  return h`<li>${vor}<a href="${url}" rel="noopener nofollow">${new URL(url).hostname}</a>${nach}</li>`;
};
const gueltigeUrl = (q) => { const u = q.match(/https?:\/\/[^\s<>"]+/)?.[0]; return !u || URL.canParse(u); };
const zeilen = (t) => t.split('\n').map((z) => z.trim()).filter(Boolean);

export function yacht({ db, params }) {
  const y = db.yacht(params[0]);
  if (!y) return null;
  const nah = db.yachten().filter((a) => a.id !== y.id).sort((a, b) => Math.abs(a.laenge - y.laenge) - Math.abs(b.laenge - y.laenge)).slice(0, 3);
  const daneben = nah.slice(0, 2).sort((a, b) => b.laenge - a.laenge);
  const skala = Math.ceil((Math.max(y.laenge, 45, ...daneben.map((a) => a.laenge)) * 1.08) / 5) * 5;
  const blatt = [['Werft', `${y.werft}, ${y.werft_land}`], ['Länge', meter(y.laenge)], ...Object.entries(YACHTFELDER).map(([k, n]) => [n, y[k]])];
  const energie = zeilen(y.energiedaten);
  const quellen = zeilen(y.quellen);
  const log = db.aenderungen(y.id);
  return seite({
    titel: y.name, aktiv: 'katalog', stand: datum(y.geaendert), beschreibung: `${y.name} von ${y.werft}, ${meter(y.laenge)}: Datenblatt, Quellen und Größenvergleich im Maßstab.`,
    inhalt: h`
<section class="breite block">
  <nav class="krumen" aria-label="Brotkrumen"><a href="/katalog">Katalog</a> / <a href="/werften/${y.werft_slug}">${y.werft}</a> / ${y.name}</nav>
  <div class="kopfzeile"><h1 class="riesig">${y.name}</h1>
  <dl class="eckdaten"><div><dt>Länge</dt><dd class="akzent">${meter(y.laenge)}</dd></div><div><dt>Stapellauf</dt><dd>${wert(y.stapellauf)}</dd></div><div><dt>Werft</dt><dd>${y.werft}</dd></div></dl></div>
</section>
<section class="breite" aria-label="Größenvergleich">
  <div class="buehne" data-skala="${skala}" data-laenge="${y.laenge}" data-name="${y.name}">
    ${daneben.map((a, i) => silhouette(a.laenge, a.profil, skala, `geist${i + 1}`))}
    ${silhouette(y.laenge, y.profil, skala, 'an')}
    ${silhouette(45, 'motor', skala, 'ihre', 'data-meine-form')}
  </div>
  <div class="wasser"></div>${lineal(skala)}
  <div class="legende"><span><i class="an"></i>${y.name} ${meter(y.laenge)}</span>${daneben.map((a, i) => h`<span><i class="geist${i + 1}"></i>${a.name} ${meter(a.laenge)}</span>`)}<span><i class="ihre"></i>Ihre Yacht</span>
    <label class="feld">Ihre Yacht daneben (Länge in m)<input type="number" min="5" max="${skala}" value="45" data-meine></label></div>
  <p data-meine-satz>Ihre Yacht mit 45 m hat ${Math.round((45 / y.laenge) * 100)} % der Länge von ${y.name}.</p>
</section>
<section class="breite block spalten">
  <div class="weit"><h2>Datenblatt</h2>
    <dl class="blatt">${blatt.map(([k, v]) => h`<div><dt>${k}</dt><dd>${wert(v)}</dd></div>`)}</dl>
    <small><b class="offen">[offen]</b> = noch keine belastbare Quelle. <a href="/methode">Wie wir prüfen</a></small></div>
  <div>${(y.energie || energie.length > 0) && h`<h2>Energiesystem</h2>${zeilen(y.energie).map((p) => h`<p>${wert(p)}</p>`)}
    ${energie.map((z) => { const i = z.indexOf(':'); return h`<div class="kasten"><small>${i > 0 ? z.slice(0, i) : 'Angabe'}</small><b>${wert(z.slice(i + 1).trim())}</b></div>`; })}`}
    <h2>Quellen</h2>${quellen.length ? h`<ol class="quellen">${quellen.map((q) => (gueltigeUrl(q) ? quelle(q) : h`<li>${q}</li>`))}</ol>` : h`<p>Für diese Yacht ist noch keine Quelle eingetragen. <a href="/kontakt?yacht=${y.slug}">Quelle einreichen</a></p>`}
    ${log.length > 0 && h`<h2>Änderungen</h2><ul class="log">${log.map((a) => h`<li><time datetime="${a.zeit}">${datum(a.zeit)}</time> <b>${a.feld}</b>: ${a.alt.length + a.neu.length > 160 ? 'Text überarbeitet' : h`${wert(a.alt)} → ${wert(a.neu)}`}</li>`)}</ul>`}
  </div>
</section>
${nah.length > 0 && h`<section class="breite block"><h2>In der Nähe im Index</h2>
  <div class="zeilen">${nah.map((n) => h`<a href="/yachten/${n.slug}"><strong>${n.name}</strong><span>${n.werft}</span><b class="akzent">${meter(n.laenge)}</b><span>${n.laenge === y.laenge ? 'gleich lang' : `${n.laenge > y.laenge ? '+' : '−'}${zahl(Math.abs(n.laenge - y.laenge))} m gegenüber ${y.name}`}</span><em>Datenblatt →</em></a>`)}</div>
  <a class="knopf voll" href="/vergleich?${new URLSearchParams([y, ...nah.slice(0, 2)].map((a) => ['y', a.slug]))}">${y.name} vergleichen</a></section>`}`,
  });
}

export function werften({ db }) {
  const yachten = db.yachten();
  return seite({
    titel: 'Werften', aktiv: 'werften', stand: datum(db.stand()),
    inhalt: h`<section class="breite block titel"><h1>Werften</h1><p>Wer die Yachten im Index gebaut hat.</p></section>
<section class="breite block ohne-oben"><div class="zeilen">${db.werften().map((w) => werftzeile(w, yachten))}</div></section>`,
  });
}
const werftzeile = (w, yachten) => h`<a href="/werften/${w.slug}"><strong>${w.name}</strong><span>${w.land}</span><span class="weit">${yachten.filter((y) => y.werft_id === w.id).map((y) => `${y.name} ${meter(y.laenge)}`).join(', ') || 'Noch keine Yacht im Index'}</span><em>Werftseite →</em></a>`;

export function werft({ db, params }) {
  const w = db.werft(params[0]);
  if (!w) return null;
  const alle = db.yachten();
  const eigene = alle.filter((y) => y.werft_id === w.id);
  const skala = buehne(alle);
  return seite({
    titel: w.name, aktiv: 'werften', stand: datum(db.stand()),
    inhalt: h`
<section class="breite block titel"><nav class="krumen" aria-label="Brotkrumen"><a href="/katalog">Katalog</a> / <a href="/werften">Werften</a> / ${w.name}</nav><h1 class="riesig">${w.name}</h1>${w.beschreibung && h`<p>${w.beschreibung}</p>`}</section>
<section class="breite"><dl class="auswahl">${[['Land', w.land], ['Gegründet', w.gegruendet], ['Standorte', w.standorte], ['Yachten im Index', eigene.length]].map(([k, v]) => h`<div><dt>${k}</dt><dd class="mittel">${wert(v)}</dd></div>`)}</dl></section>
<section class="breite block"><h2>Im Index</h2>${eigene.length ? eigene.map((y) => yachtzeile(y, skala)) : h`<p>Von dieser Werft ist noch keine Yacht im Index.</p>`}<small>Gleicher Maßstab wie im Katalog: volle Breite = ${skala} m.</small></section>
<section class="breite block"><h2>Weitere Werften</h2><div class="zeilen">${db.werften().filter((a) => a.id !== w.id).map((a) => werftzeile(a, alle))}</div></section>`,
  });
}

export function vergleich({ db, url }) {
  const index = db.yachten();
  const alle = index.some((y) => y.slug === TINKER.slug) ? index : [...index, TINKER].sort((a, b) => b.laenge - a.laenge);
  const nach = new Map(alle.map((y) => [y.slug, y]));
  const frage = url.searchParams.getAll('y').slice(0, 3);
  const start = ['breakthrough', 'tinker', 'sunreef-80-eco'].every((s) => nach.has(s)) ? ['breakthrough', 'tinker', 'sunreef-80-eco'] : alle.slice(0, 3).map((y) => y.slug);
  const plaetze = [0, 1, 2].map((i) => nach.get((frage.length ? frage : start)[i]));
  const wahl = plaetze.map((y, i) => y && { ...y, farbe: `v${i + 1}` }).filter(Boolean);
  const skala = Math.max(20, ...wahl.map((y) => y.laenge)) * 1.08;
  const sortiert = wahl.toSorted((a, b) => b.laenge - a.laenge);
  const [L, S] = [sortiert[0], sortiert.at(-1)];
  const satz = wahl.length < 2 ? 'Wählen Sie mindestens zwei Yachten.'
    : L.laenge === S.laenge ? 'Diese Yachten sind gleich lang.'
      : `${L.name} ist ${zahl(L.laenge / S.laenge)}-mal so lang wie ${S.name}: ${zahl(L.laenge - S.laenge)} m Unterschied.`;
  const merkmale = [['Werft', 'werft'], ...Object.entries(YACHTFELDER).map(([k, n]) => [n, k])];
  return seite({
    titel: 'Vergleich', aktiv: 'vergleich', stand: datum(db.stand()),
    inhalt: h`
<section class="breite block titel"><h1>Vergleich</h1><p>Bis zu drei Yachten übereinander, am Bug ausgerichtet und im selben Maßstab. Auch unser Entwurf Tinker lässt sich danebenlegen.</p></section>
<form class="breite wahl" action="/vergleich" data-auto>${plaetze.map((p, i) => h`<label class="feld"><span><i class="farbe v${i + 1}"></i> Yacht ${i + 1}</span><select name="y"><option value="">– keine –</option>${alle.map((y) => h`<option value="${y.slug}"${y.id === p?.id && raw(' selected')}>${y.name} · ${meter(y.laenge)}</option>`)}</select></label>`)}<button class="knopf voll">Vergleichen</button></form>
<section class="breite" aria-label="Profile übereinander">
  <div class="buehne bug">${sortiert.map((y) => silhouette(y.laenge, y.profil, skala, y.farbe))}</div><div class="wasser"></div>${lineal(skala, true)}
  <p class="satz">${satz}</p>
</section>
<section class="breite block"><div class="tafel"><table>
  <thead><tr><th scope="col">Merkmal</th>${wahl.map((y) => h`<th scope="col" class="${y.farbe}"><a href="${y.entwurf ? '/tinker' : `/yachten/${y.slug}`}">${y.name}</a></th>`)}</tr></thead>
  <tbody><tr><th scope="row">Länge</th>${wahl.map((y) => h`<td>${meter(y.laenge)}</td>`)}</tr>${merkmale.map(([n, k]) => h`<tr><th scope="row">${n}</th>${wahl.map((y) => h`<td>${wert(y[k])}</td>`)}</tr>`)}</tbody>
</table></div><a class="knopf" href="/katalog">Zurück zum Katalog</a></section>`,
  });
}

export const pruefsatz = (e) => `Hinweise mit Quelle prüfen wir ${e.frist ? `innerhalb von ${e.frist} Werktagen` : 'so bald wie möglich'}.`;

export function methode({ db }) {
  const alle = db.yachten();
  const skala = buehne(alle);
  const beispiele = [...new Set([alle[0], alle.find((y) => y.hervorgehoben) ?? alle[Math.floor(alle.length / 2)], alle.at(-1)])].filter(Boolean);
  const teile = [
    ['Ein Maßstab für alle', `Jede Silhouette wird mit demselben Faktor gezeichnet: Meter Länge über alles zu Bildschirmbreite. ${skala} m füllen die volle Breite. Eine 24-m-Yacht ist deshalb wirklich klein, und das ist gewollt.`, 'Die Profile sind schematisch. Sie zeigen Typ und Proportion, nicht die echte Linienführung.'],
    ['Woher die Zahlen stammen', 'Wir übernehmen nur Werte, die in mindestens einer überprüfbaren Quelle stehen: Angaben der Werft, Register von Klassifikationsgesellschaften oder datierte Fachpresse.', 'Jede Quelle steht im Datenblatt der Yacht. Widersprechen sich Quellen, nennen wir beide und den Stand.'],
    ['Was [offen] bedeutet', 'Rot markierte Felder haben noch keine belastbare Quelle. Wir schätzen nicht und füllen nichts aus Ähnlichkeit auf.', 'Ein Index mit Lücken ist ehrlicher als einer, der vollständig aussieht.'],
    ['Wann eine Yacht aufgenommen wird', 'Aufgenommen wird, was abgeliefert ist und bei Antrieb, Energiesystem oder Bauweise etwas zeigt, das zum Zeitpunkt der Ablieferung neu war.', h`Projekte und Renderings ohne Stapellauf führen wir nicht im Index. Unser eigener Entwurf, die Motoryacht Tinker, hat deshalb <a href="/tinker">eine eigene Seite</a>. Länge allein ist kein Kriterium.`],
    ['Korrekturen', `Fehler korrigieren wir sichtbar: Im Datenblatt steht, was sich wann geändert hat. ${pruefsatz(db.einstellungen())}`],
  ];
  return seite({
    titel: 'Methode', aktiv: 'methode', stand: datum(db.stand()),
    inhalt: h`
<section class="breite block titel"><h1>Methode</h1><p>Wie eine Yacht in den Index kommt, woher jede Zahl stammt und warum manche Felder rot bleiben.</p></section>
<section class="breite" aria-label="Maßstab"><div class="buehne">${beispiele.map((y, i) => silhouette(y.laenge, y.profil, skala, i === 0 ? 'geist1' : i === 1 ? 'an' : 'ihre'))}</div><div class="wasser"></div><small>Volle Breite = ${skala} m. ${beispiele.map((y) => `${y.name} ${meter(y.laenge)}`).join(', ')}.</small></section>
<section class="breite block">${teile.map(([titel, ...text], i) => h`<div class="abschnitt"><h2><i>0${i + 1}</i>${titel}</h2><div>${text.map((p) => h`<p>${p}</p>`)}</div></div>`)}
  <div class="reihe"><a class="knopf voll" href="/kontakt">Quelle oder Korrektur einreichen</a><a class="knopf" href="/katalog">Zum Katalog</a></div></section>`,
  });
}

export function kontakt({ db, url }, werte = {}, fehler = []) {
  const e = db.einstellungen();
  const gesendet = url.searchParams.has('gesendet') && !fehler.length;
  const yachtSlug = werte.yacht ?? url.searchParams.get('yacht') ?? '';
  const thema = Number(werte.thema ?? 0);
  const wege = [['E-Mail', e.email], ['Post', [e.name, e.strasse, e.ort].filter(Boolean).join(', ')], ['Presse', e.presse_email]].filter(([, v]) => v);
  return seite({
    titel: 'Kontakt', aktiv: 'kontakt', stand: datum(db.stand()),
    inhalt: h`<section class="breite block spalten">
  <div class="titel"><h1>Kontakt</h1><p>Sie haben eine Quelle für ein <b class="offen">[offen]</b>-Feld, einen Fehler gefunden oder eine Yacht, die in den Index gehört? Schreiben Sie uns, am besten mit Link.</p>
  ${wege.length > 0 && h`<dl class="blatt">${wege.map(([k, v]) => h`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>`}</div>
  <div class="weit">${gesendet
    ? h`<div class="meldung" role="status"><h2>Danke für Ihren Hinweis.</h2><p>Ihre Nachricht ist angekommen. ${pruefsatz(e)}</p><a class="knopf" href="/kontakt">Weitere Nachricht</a></div>`
    : h`<form method="post" action="/kontakt" class="formular">
    ${fehler.length > 0 && h`<div class="meldung fehler" role="alert">${fehler.map((f) => h`<p>${f}</p>`)}</div>`}
    <fieldset><legend>Anliegen</legend><div class="chips">${THEMEN.map((t, i) => h`<label class="chip"><input type="radio" name="thema" value="${i}"${i === thema && raw(' checked')}>${t}</label>`)}</div></fieldset>
    <div class="paar"><label class="feld">Name<input name="name" autocomplete="name" maxlength="120" value="${werte.name ?? ''}"></label><label class="feld">E-Mail<input type="email" name="email" required autocomplete="email" maxlength="200" value="${werte.email ?? ''}"></label></div>
    <label class="feld">Betrifft Yacht<select name="yacht"><option value="">Keine bestimmte / neue Yacht</option>${db.yachten().map((y) => h`<option value="${y.slug}"${y.slug === yachtSlug && raw(' selected')}>${y.name}</option>`)}</select></label>
    <label class="feld">Nachricht<textarea name="text" required rows="6" maxlength="5000" placeholder="Was stimmt nicht, und wo steht es? Link zur Quelle hilft.">${werte.text ?? ''}</textarea></label>
    <label class="falle" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
    <label class="haken"><input type="checkbox" name="einwilligung" value="1" required><span>Ich habe die <a href="/datenschutz">Datenschutzerklärung</a> gelesen und bin einverstanden, dass meine Angaben zur Bearbeitung gespeichert werden.</span></label>
    <button class="knopf voll">Nachricht senden</button></form>`}</div>
</section>`,
  });
}

export const fehlerseite = (titel, text) => seite({ titel, noindex: true, inhalt: h`<section class="breite block titel"><h1>${titel}</h1><p>${text}</p><div class="reihe"><a class="knopf voll" href="/">Zur Startseite</a></div></section>` });
