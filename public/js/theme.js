// Läuft vor dem ersten Zeichnen, damit die dunkle Ansicht nicht hell aufblitzt.
{
  let dunkel = matchMedia('(prefers-color-scheme: dark)').matches;
  try { const w = localStorage.getItem('speer-dark'); if (w) dunkel = w === '1'; } catch {}
  document.documentElement.classList.toggle('dunkel', dunkel);
}
