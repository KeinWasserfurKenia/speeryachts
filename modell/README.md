# 3D-Modell der Motoryacht Tinker

Quelldateien zum Entwurf. Die Website braucht diesen Ordner nicht.

| Datei | Inhalt |
| --- | --- |
| `yacht_A.blend` | Variante A, Halbgleiter mit 4 m breitem Pool |
| `yacht_B.blend` | Variante B, Verdränger mit 6 m breitem Pool und Ballastkiel |
| `Raumplan_A`, `Raumplan_B` | Seitenansicht und alle Decks, als SVG und PNG |
| `yacht_v6.py` | Blender-Skript, das Modell und Renderings erzeugt |

## Neu rendern

Braucht Blender 5 und den OBJ-Export aus Tinkercad (nicht in diesem Ordner):

```bash
blender --background --python yacht_v6.py -- tinker.obj ausgabe final hero,pool,night A
```

Reihenfolge: OBJ-Datei, Ausgabeordner, `final` oder `preview`, Ansichten, Variante `A` oder `B`.
Ansichten: `hero`, `bridge`, `aerial`, `hull`, `pool`, `salon`, `stern`, `skylounge`, `night`, `master`.

Das Skript schreibt auch einen Raumplan, aber mit älteren Beschriftungen. Gültig sind die Pläne in diesem Ordner.

## Renderings der Website

Die Bilder in `public/tinker/A` und `public/tinker/B` entstehen aus den fertigen Szenen `yacht_A.blend` und `yacht_B.blend`
mit den Skripten in `render/`. Dafür braucht es kein Tinkercad-OBJ, nur das Python-Paket `bpy` (Blender 5) und `pillow`.

- `warp.py` begradigt den Rumpf am Bug wie im Generalplan
- `enhance.py` ergänzt Wolken, feinere See, Tiefenschärfe, Boote, Möwen und Deko an Deck
- `interior.py` gibt den Innenräumen Holzmaserung, Stoffe, Leinen, Marmor, weiche Polster, Pflanzen, Bilder, Lampen und gedeckte Tische
- `render.py` rendert die Ansichten mit Cycles, auf einer NVIDIA-Grafikkarte über OptiX
- `post.py` verkleinert auf 1920 × 1080 und gibt einen leichten Kamera-Look

```bash
BLEND_DIR=modell python modell/render/render.py -- A hero,bridge,aerial,hull,pool,salon,stern,skylounge,night,master 1920 512 ausgabe enh
python modell/render/post.py ausgabe public/tinker
```

Auf einer RTX 4080 dauert ein Bild 6 bis 40 Sekunden, auf einer CPU mit 4 Kernen mehrere Minuten.
