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
