{
const $ = id => document.getElementById(id), all = s => [...document.querySelectorAll(s)];
const DAY = [["06:10","Morgengrauen"],["07:30","Brücke"],["10:00","Von oben"],["11:15","Tauchgang"],["13:00","Pool"],["16:00","Rundgang"],["18:45","Goldene Stunde"],["19:50","Skylounge"],["21:30","Vor Anker"],["23:00","Eignerkabine"]];
const V = {
  A: {
    engine: "Variante A geht mit drei Motoren auf bis zu 30,7 Knoten.",
    hull: "Variante A ist ein Halbgleiter aus Aluminium: flacher Boden, scharfe Kimmkante, drei Propeller. Gebaut, um sich aus dem Wasser zu heben.",
    pool: "Vier Meter breit, mit Teakdecks zu beiden Seiten. Die geringere Breite hält das schwappende Wasser im Zaum.",
    spec: [["Maße","4,0 × 6,3 m"],["Wassertiefe","ca. 1,2 m"],["Füllung","ca. 30 t"],["Einstieg","2 Treppen"]],
    roll: "Zwei Kreiselstabilisatoren dämpfen das Rollen, die Eigenrollzeit liegt bei 3,8 Sekunden.",
    side: "Drei Propeller und Ruder unter dem Heck", deck: "Pool 4 m breit, mit Seitendecks"
  },
  B: {
    engine: "Variante B läuft mit zwei Motoren ruhig und sparsam, bis 16,1 Knoten.",
    hull: "Variante B ist ein Verdränger mit Stahlrumpf: tieferes V, zwei große Propeller und ein Kiel mit 30 t Ballast, der den Schwerpunkt unten hält.",
    pool: "Sechs Meter breit, fast von Bordwand zu Bordwand. Möglich machen das der breite Rumpf und 30 t Ballast im Kiel.",
    spec: [["Maße","6,0 × 6,3 m"],["Wassertiefe","ca. 1,2 m"],["Füllung","ca. 45 t"],["Einstieg","2 Treppen"]],
    roll: "Zwei Kreiselstabilisatoren dämpfen das Rollen, die Eigenrollzeit liegt bei 4,5 Sekunden.",
    side: "Ballastkiel mittschiffs, zwei Propeller achtern", deck: "Pool 6 m breit"
  }
};
const CMP = [["Höchstgeschwindigkeit, Pool leer",30.7,16.1,"30,7 kn","16,1 kn"],["Reichweite bei 10 Knoten",2280,2100,"2.280 sm","2.100 sm"],["Reichweite in Marschfahrt",430,1140,"430 sm","1.140 sm"],["Tiefgang",2.06,2.38,"2,06 m","2,38 m"]];
const TECH = [["Bauweise","Aluminium","Stahlrumpf, Aluminium-Aufbau"],["Rumpfform","Knickspant, 11–14° Aufkimmung","Knickspant, 16–22° Aufkimmung"],["Antrieb","3 × 1.939 kW","2 × 560 kW"],["Tempo mit vollem Pool","28,0 kn","15,1 kn"],["Kielballast","keiner","30 t"],["Kleinstes GM","1,67 m","0,67 m"],["IMO IS-Code 2008","bis auf einen Fall erfüllt*","erfüllt"],["Stabilisierung","2 Gyros, Seakeeper 40","2 Gyros, Seakeeper 40"]];
let v = "A";
try { if (localStorage.getItem("tinkerVar") === "B") v = "B"; } catch (e) {}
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
  crop($("win"), c, `${t}, Variante ${v}`);
  all("#dtabs button").forEach((b,i) => b.setAttribute("aria-pressed", i === deck));
  all("#zones button").forEach((b,i) => b.setAttribute("aria-pressed", i === zone));
  $("zones").classList.toggle("off", !deck);
  $("planTitle").textContent = `Generalplan, Variante ${v}`;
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
  all(".ab button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === v));
  $("engine").textContent = d.engine; $("hullText").textContent = d.hull; $("poolText").textContent = d.pool; $("roll").textContent = d.roll;
  $("poolSpec").innerHTML = d.spec.map(([a,b]) => `<li>${a}<b>${b}</b></li>`).join("");
  $("cmp").innerHTML = CMP.map(([t,a,b,ta,tb]) => { const m = Math.max(a,b);
    return `<div><h3>${t}</h3>` + [["A",a,ta],["B",b,tb]].map(([n,x,s]) => `<div class="row${n===v?" on":""}"><span>${n}</span><i><b style="width:${x/m*100}%"></b></i><span>${s}</span></div>`).join("") + "</div>"; }).join("");
  $("tech").tBodies[0].innerHTML = TECH.map(r => `<tr><td>${r[0]}</td><td class="${v==="A"?"on":""}">${r[1]}</td><td class="${v==="B"?"on":""}">${r[2]}</td></tr>`).join("");
  drawPlan();
};
all(".ab button").forEach(b => b.onclick = () => { v = b.dataset.v; try { localStorage.setItem("tinkerVar", v); } catch (e) {} render(); });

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
all("button.zoom").forEach(b => b.onclick = () => { lb.classList.remove("big"); $("lbi").src = src(b.dataset.i); $("lbi").alt = b.dataset.cap; show(`${b.dataset.cap}, Variante ${v}`); });
$("planBig").onclick = () => { const c = CROP[deck], cap = `${DECKS()[deck][0]}, Variante ${v}`; lb.classList.add("big"); crop($("lbw"), c, cap); $("lbw").style.width = `min(100%, calc((100vh - 130px) * ${c[2]/c[3]}))`; show(cap); };
$("lbx").onclick = () => lb.close();
lb.onclick = e => { if (e.target === lb || e.target.classList.contains("box")) lb.close(); };
render(); move();
}
