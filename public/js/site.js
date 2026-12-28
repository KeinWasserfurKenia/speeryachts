const alle = (s) => [...document.querySelectorAll(s)];
const eins = (s) => document.querySelector(s);
const zahl = (n) => String(Math.round(n * 10) / 10).replace('.', ',');

// Helle und dunkle Ansicht
const thema = eins('#theme');
if (thema) {
  const wurzel = document.documentElement;
  const text = () => { thema.textContent = wurzel.classList.contains('dunkel') ? 'Hell' : 'Dunkel'; };
  thema.addEventListener('click', () => {
    const an = wurzel.classList.toggle('dunkel');
    try { localStorage.setItem('speer-dark', an ? '1' : '0'); } catch {}
    text();
  });
  text();
}

// "Ihre Yacht" im Maßstab daneben
const meine = eins('[data-meine]');
if (meine) {
  const buehne = eins('.buehne[data-skala]');
  const form = eins('[data-meine-form]');
  const zeige = () => {
    const wert = Math.min(Number(meine.max), Number(meine.value) || 0);
    form.style.display = wert > 0 ? '' : 'none';
    // Auf der Startseite liegt dort zuerst Tinker.
    const name = wert === Number(meine.dataset.tinker) ? 'Tinker' : 'Ihre Yacht';
    form.style.width = `${(wert / buehne.dataset.skala) * 100}%`;
    const text = eins('[data-meine-text]');
    if (text) { text.textContent = `${name} · ${zahl(wert)} m`; text.style.marginBottom = `${(wert / buehne.dataset.skala) * 19}%`; }
    const satz = eins('[data-meine-satz]');
    if (satz) satz.textContent = `Ihre Yacht mit ${zahl(wert)} m hat ${Math.round((wert / buehne.dataset.laenge) * 100)} % der Länge von ${buehne.dataset.name}.`;
  };
  meine.addEventListener('input', zeige);
  zeige();
}

// Startseite: Yacht an der Wasserlinie auswählen, zweiter Klick öffnet das Datenblatt
for (const link of alle('[data-wahl]')) {
  link.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || link.getAttribute('aria-current')) return;
    e.preventDefault();
    alle('[data-wahl]').forEach((l) => (l === link ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current')));
    alle('.flotte [data-id]').forEach((s) => s.classList.toggle('an', s.dataset.id === link.dataset.wahl));
    for (const k of ['name', 'laenge', 'werft', 'verhaeltnis']) eins(`[data-aus=${k}]`).textContent = link.dataset[k];
    eins('[data-aus-link]').href = link.href;
  });
}

// Vergleich: Auswahl sofort übernehmen
for (const f of alle('form[data-auto]')) f.addEventListener('change', () => f.requestSubmit());

// Löschen nur nach Rückfrage
for (const f of alle('form[data-frage]')) f.addEventListener('submit', (e) => { if (!confirm(f.dataset.frage)) e.preventDefault(); });
