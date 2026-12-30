# Bug im fertigen Modell begradigen: zwischen y=-172.2 und y=-108.1 (mm, Modell) gerade statt mit Delle.
import math
S = 0.09; CX = -15.0; Y_TIP = -214.0; WB = (7.5 / S / 2) / 35.0
def lerp(a, b, f): return a + (b - a) * f
def clamp(v, a, b): return max(a, min(b, v))
def sstep(u): u = clamp(u, 0, 1); return u * u * (3 - 2 * u)
def hd_old(y):
    if y <= Y_TIP: return 0.0
    if y <= -149: w = 20.0 * ((y - Y_TIP) / 65.0) ** 0.8
    elif y <= -89: w = lerp(20.0, 35.0, sstep((y + 149) / 60.0) * 0.6 + 0.4 * (y + 149) / 60.0)
    else: w = 35.0
    return w * WB
YA, YB = -172.2, -108.1
WA, WB_ = hd_old(YA), hd_old(YB)
def hd_new(y):
    if YA < y < YB: return lerp(WA, WB_, (y - YA) / (YB - YA))
    return hd_old(y)
def ratio(y):
    o = hd_old(y)
    return hd_new(y) / o if o > 1e-6 else 1.0
def warp_scene(bpy):
    n = 0
    names = ['Hull', 'Deck', 'Rail_Top', 'Rail_Mid_P', 'Rail_Mid_S', 'RubRail_-1', 'RubRail_1']
    for nm in names:
        o = bpy.data.objects.get(nm)
        if not o: continue
        if o.type == 'MESH':
            for v in o.data.vertices:
                r = ratio(v.co.y)
                if r != 1.0: v.co.x = CX + (v.co.x - CX) * r; n += 1
            o.data.update()
        else:
            for s in o.data.splines:
                for p in (s.bezier_points if s.type == 'BEZIER' else s.points):
                    r = ratio(p.co[1])
                    if r != 1.0:
                        c = p.co; c[0] = CX + (c[0] - CX) * r; p.co = c; n += 1
                        if s.type == 'BEZIER':
                            for hnd in ('handle_left', 'handle_right'):
                                h = getattr(p, hnd); h.x = CX + (h.x - CX) * ratio(h.y); setattr(p, hnd, h)
    for o in bpy.data.objects:
        if o.name.startswith(('Stanchion_', 'Cleat_')) or o.name == 'BowPost':
            if o.type == 'MESH' and o.name.startswith('Cleat_'):
                cy = sum(v.co.y for v in o.data.vertices) / len(o.data.vertices); cx = sum(v.co.x for v in o.data.vertices) / len(o.data.vertices)
                dx = CX + (cx - CX) * ratio(cy) - cx
                if dx:
                    for v in o.data.vertices: v.co.x += dx
                    n += 1
            else:
                r = ratio(o.location.y)
                if r != 1.0: o.location.x = CX + (o.location.x - CX) * r; n += 1
    return n

# Lücken der entfernten Lounge-Wände schließen (Modell-mm): vordere Glaswand y -118..-117, Brüstung zur Skylounge y = -79
GAPS_X = [(-25.0, -24.0), (-6.0, -5.0)]
def fix_bridge(bpy):
    """Monitore ragten durch die schräge Scheibe, die Holzwände hinter der Brücke durch die Seitenwand."""
    n = 0
    for o in bpy.data.objects:
        if o.name.startswith(('ScreenBody_', 'ScreenFace_')) and o.type == 'MESH':
            for v in o.data.vertices: v.co.y += 3.0
            o.data.update(); n += 1
        if o.name in ('BulkheadL', 'BulkheadR') and o.type == 'MESH':
            for v in o.data.vertices: v.co.x = max(-38.3, min(8.3, v.co.x))
            o.data.update(); n += 1
    return n
def _obj(bpy, name, verts, faces, mat):
    yacht = bpy.data.objects['Yacht']
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update(); me.materials.append(mat)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    o.parent = yacht; o.matrix_parent_inverse.identity(); return o
def _quad(x0, x1, y, z0, z1): return [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]
def fill_lounge_gaps(bpy):
    import bmesh
    sup = bpy.data.objects['Superstructure']
    mats = {m.name: m for m in sup.data.materials}
    made = 0
    # 1) Vordere Wand: Lücken füllen und innen wie außen je eine durchgehende Fläche ohne Fugen
    for x0, x1 in GAPS_X:
        v = [(x0, -118.0, 50.0), (x1, -118.0, 50.0), (x1, -117.0, 50.0), (x0, -117.0, 50.0), (x0, -118.0, 60.0), (x1, -118.0, 60.0), (x1, -117.0, 60.0), (x0, -117.0, 60.0)]
        _obj(bpy, f'LoungeGap_{x0}', v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mats['Gelcoat_White']); made += 1
    _obj(bpy, 'LoungeWallAft', _quad(-33.4, 3.3, -116.96, 50.0, 60.0), [(3, 2, 1, 0)], mats['Gelcoat_White']); made += 1
    _obj(bpy, 'LoungeWallInner', _quad(-33.4, 3.3, -118.04, 50.0, 60.0), [(0, 1, 2, 3)], mats['Gelcoat_White']); made += 1
    # 2) Glasbrüstung zur Skylounge (y = -79): Lücken passgenau füllen, zweilagig wie die Nachbarpaneele, ohne Überlappung
    glass = mats['Superstructure']
    # Alle Brüstungspaneele, die bei z = 50 beginnen, durch eine durchgehende Scheibe ersetzen (die Front darüber bleibt)
    bm = bmesh.new(); bm.from_mesh(sup.data)
    def brust(f):
        c = f.calc_center_median(); zs = [v.co.z for v in f.verts]
        return abs(f.normal.y) > 0.9 and abs(c.y + 79.0) < 0.2 and -40 < c.x < 10 and abs(min(zs) - 50.0) < 0.3
    sel = [f for f in bm.faces if brust(f)]
    geom = list({e for f in sel for e in f.edges}) + list({v for f in sel for v in f.verts}) + sel
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, 60.0), plane_no=(0, 0, 1))   # hohe Paneele bei 60 teilen, oberer Teil bleibt
    low = [f for f in bm.faces if brust(f) and max(v.co.z for v in f.verts) < 60.05]
    bmesh.ops.delete(bm, geom=low, context='FACES'); bm.to_mesh(sup.data); bm.free(); sup.data.update()
    _obj(bpy, 'LoungeGlass', _quad(-39.0, 9.0, -79.0, 50.0, 60.0) + _quad(-39.0, 9.0, -79.0, 50.0, 60.0), [(0, 1, 2, 3), (4, 5, 6, 7)], glass); made += 1
    return made, len(low)
