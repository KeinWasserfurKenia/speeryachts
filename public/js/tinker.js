{
const $ = id => document.getElementById(id), all = s => [...document.querySelectorAll(s)];
const DAY = [["06:10","Morgengrauen"],["07:30","Brücke"],["10:00","Von oben"],["11:15","Tauchgang"],["13:00","Pool"],["16:00","Rundgang"],["18:45","Goldene Stunde"],["19:50","Skylounge"],["21:30","Vor Anker"],["23:00","Eignerkabine"]];
const V = {
  A: {
    engine: "Drei Motoren bringen sie auf bis zu 30,7 Knoten, mit vollem Pool noch auf 28.",
    hull: "Tinker ist ein Halbgleiter aus Aluminium: flacher Boden, scharfe Kimmkante, drei Propeller. Gebaut, um sich aus dem Wasser zu heben.",
    pool: "Vier Meter breit, mit Teakdecks zu beiden Seiten. Die geringere Breite hält das schwappende Wasser im Zaum.",
    spec: [["Maße","4,0 × 6,3 m"],["Wassertiefe","ca. 1,2 m"],["Füllung","ca. 30 t"],["Einstieg","2 Treppen"]],
    roll: "Zwei Kreiselstabilisatoren dämpfen das Rollen, die Eigenrollzeit liegt bei 3,8 Sekunden.",
    side: "Drei Propeller und Ruder unter dem Heck", deck: "Pool 4 m breit, mit Seitendecks"
  }
};
const CMP = [["Höchstgeschwindigkeit","30,7 kn"],["Mit vollem Pool","28,0 kn"],["Reichweite bei 10 Knoten","2.280 sm"],["Reichweite in Marschfahrt","430 sm"],["Tiefgang mit Propeller","2,06 m"],["Kleinstes GM","1,67 m"]];
const TECH = [["Bauweise","Aluminium, Rumpf und Aufbau"],["Rumpfform","Knickspant, 11–14° Aufkimmung"],["Antrieb","3 × 1.939 kW"],["Tempo mit vollem Pool","28,0 kn"],["Kielballast","keiner"],["Kleinstes GM","1,67 m"],["IMO IS-Code 2008","bis auf einen Fall erfüllt*"],["Stabilisierung","2 Gyros, Seakeeper 40"]];
const v = "A";
const src = n => `/static/tinker/${v}/${n}.${n === "hull" ? "webp" : "jpg"}`;

// Generalplan: Ausschnitte in SVG-Einheiten (1400 x 1960)
let deck = 2, zone = 1;
const CROP = [[50,130,1320,420],[125,634,1240,262],[125,1074,1240,262],[125,1514,1240,262]];
const DECKS = () => [
  ["Seitenansicht","36,4 m lang, 7,5 m breit",["Brücke vorn, Skylounge darüber, Pool auf dem Achterdeck",V[v].side]],
  ["Oberdeck","Boden 4,5 m über Wasser",["Vordeck-Lounge ohne Trennwände","Skylounge mit Bar und Kino","Dachüberstand achtern"]],
  ["Hauptdeck","Boden 2,25 m über Wasser",["Brücke und Pantry","Essbereich und Salon",V[v].deck,"Sonnenliegen, Hecktreppe, Badeplattform"]],
  ["Unterdeck","Boden ca. 1 m unter Wasser",["Crew-Kabinen, Messe, Kombüse","VIP-Kabine und zwei Gästekabinen, je mit Bad","Eignerkabine mit Bad und Ankleide","Maschinenraum und Tender-Garage"]]];
const narrow = matchMedia("(max-width:760px)");
const crop = (el, [x,y,w,h], alt) => {
  const i = el.firstElementChild, s = `/static/tinker/${v}/plan.svg`;
  if (i.getAttribute("src") !== s) i.src = s;
  i.alt = alt; el.style.aspectRatio = `${w}/${h}`;
  i.style.width = 1400/w*100 + "%"; i.style.left = -x/w*100 + "%"; i.style.top = -y/h*100 + "%";
};
const drawPlan = () => {
  const [t,z,l] = DECKS()[deck], c = [...CROP[deck]];
  if (narrow.matches && deck) { c[0] = [125,515,905][zone]; c[2] = 460; }
  crop($("win"), c, t);
  all("#dtabs button").forEach((b,i) => b.setAttribute("aria-pressed", i === deck));
  all("#zones button").forEach((b,i) => b.setAttribute("aria-pressed", i === zone));
  $("zones").classList.toggle("off", !deck);
  $("planTitle").textContent = "Generalplan";
  $("dhead").innerHTML = `<strong>${t}</strong>${z}`;
  $("dlist").innerHTML = l.map(x => `<li>${x}</li>`).join("");
};
$("dtabs").innerHTML = ["Seite","Oberdeck","Hauptdeck","Unterdeck"].map((t,i) => `<button data-d="${i}">${t}</button>`).join("");
$("dtabs").onclick = e => { const b = e.target.closest("button"); if (b) { deck = +b.dataset.d; drawPlan(); } };
$("zones").onclick = e => { const b = e.target.closest("button"); if (b) { zone = +b.dataset.z; drawPlan(); } };
narrow.addEventListener("change", drawPlan);

const render = () => {
  const d = V[v];
  all("img[data-i]").forEach(i => { i.src = src(i.dataset.i); });
  $("engine").textContent = d.engine; $("hullText").textContent = d.hull; $("poolText").textContent = d.pool; $("roll").textContent = d.roll;
  $("poolSpec").innerHTML = d.spec.map(([a,b]) => `<li>${a}<b>${b}</b></li>`).join("");
  $("cmp").innerHTML = `<ul class="spec">${CMP.map(([a,b]) => `<li>${a}<b>${b}</b></li>`).join("")}</ul>`;
  $("tech").tBodies[0].innerHTML = TECH.map(r => `<tr><td>${r[0]}</td><td class="on">${r[1]}</td></tr>`).join("");
  drawPlan();
};

// Tageslinie: die Sonne wandert mit dem Scrollstand von Kapitel zu Kapitel
const pos = DAY.map((_,i) => i/(DAY.length-1)*100);
$("day").innerHTML = '<span class="now" id="now"></span><i class="sun" id="sun"></i>' + DAY.map(([t,n],i) => `<a href="#s${i}" style="left:${pos[i]}%" title="${n}">${t}</a>`).join("");
const secs = DAY.map((_,i) => $("s"+i)), links = all("#day a");
let tick = 0;
const move = () => {
  tick = 0;
  const y = scrollY + innerHeight*.35, tops = secs.map(s => s.offsetTop);
  let i = 0; while (i < tops.length-1 && y >= tops[i+1]) i++;
  const end = i < tops.length-1 ? tops[i+1] : tops[i] + secs[i].offsetHeight;
  const f = Math.min(1, Math.max(0, (y - tops[i])/(end - tops[i])));
  $("sun").style.left = (i < tops.length-1 ? pos[i] + (pos[i+1]-pos[i])*f : 100) + "%";
  $("sun").classList.toggle("moon", i >= 8);
  $("now").textContent = DAY[i].join("  ");
  links.forEach((a,k) => k === i ? a.setAttribute("aria-current","true") : a.removeAttribute("aria-current"));
};
addEventListener("scroll", () => { tick = tick || requestAnimationFrame(move); }, {passive:true});
addEventListener("resize", move);

const lb = $("lb"), show = cap => { $("lbc").textContent = cap; try { lb.showModal(); } catch (e) { lb.setAttribute("open",""); } };
all("button.zoom").forEach(b => b.onclick = () => { lb.classList.remove("big"); $("lbi").src = src(b.dataset.i); $("lbi").alt = b.dataset.cap; show(b.dataset.cap); });
$("planBig").onclick = () => { const c = CROP[deck], cap = DECKS()[deck][0]; lb.classList.add("big"); crop($("lbw"), c, cap); $("lbw").style.width = `min(100%, calc((100vh - 130px) * ${c[2]/c[3]}))`; show(cap); };
$("lbx").onclick = () => lb.close();
lb.onclick = e => { if (e.target === lb || e.target.classList.contains("box")) lb.close(); };
render(); move();
}
