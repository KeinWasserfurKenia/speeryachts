// HTML-Vorlagen: h`...` maskiert jeden eingesetzten Wert, außer er stammt selbst aus h`...` oder raw().
class Html {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}

const ZEICHEN = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ZEICHEN[c]);
export const raw = (s) => new Html(s);

const teil = (v) => {
  if (v == null || v === false || v === true) return '';
  if (Array.isArray(v)) return v.map(teil).join('');
  return v instanceof Html ? v.s : esc(v);
};

export const h = (teile, ...werte) => new Html(teile.reduce((aus, t, i) => aus + teil(werte[i - 1]) + t));

export const OFFEN = '[offen]';
export const zahl = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
export const meter = (n) => zahl(n) + ' m';

// Leere Felder erscheinen als rotes [offen], auch mitten im Text.
export const wert = (v) => {
  const text = v == null || v === '' ? OFFEN : String(v);
  return text.split(OFFEN).flatMap((t, i) => (i ? [h`<b class="offen">${OFFEN}</b>`, t] : [t]));
};

export const datum = (iso) => iso.slice(0, 10).split('-').reverse().join('.');
export const zeitpunkt = (iso) => new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' }).format(new Date(iso));
