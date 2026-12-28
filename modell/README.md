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
