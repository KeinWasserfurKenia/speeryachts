"""Innenräume fast echt: Materialien mit Maserung und Gewebe, weiche Polster, Ausstattung, warmes Licht."""
import math, random
R = random.Random(5)
def _tree(m):
    m.use_nodes = True; nt = m.node_tree
    for n in list(nt.nodes): nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(b.outputs[0], out.inputs['Surface']); return nt.nodes, nt.links, b
def _pos(N, L, scale=(1, 1, 1)):
    g = N.new('ShaderNodeNewGeometry'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = scale
    L.new(g.outputs['Position'], mp.inputs['Vector']); return mp.outputs[0]
def _ramp(N, L, fac, c0, c1, p0=0.0, p1=1.0):
    r = N.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position = p0; e[0].color = (*c0, 1); e[1].position = p1; e[1].color = (*c1, 1)
    L.new(fac, r.inputs[0]); return r.outputs[0]
def _bump(N, L, h, strength, dist=0.002, normal=None):
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = strength; bp.inputs['Distance'].default_value = dist
    L.new(h, bp.inputs['Height'])
    if normal is not None: L.new(normal, bp.inputs['Normal'])
    return bp.outputs[0]
def wood(m, dark, light, rough=0.38, grain=38.0, planks=False, coat=0.25):
    N, L, b = _tree(m)
    v = _pos(N, L, (1.0, 0.06, 0.12))
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.0; nz.inputs['Detail'].default_value = 6; L.new(v, nz.inputs['Vector'])
    wv = N.new('ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'X'; wv.inputs['Scale'].default_value = grain
    wv.inputs['Distortion'].default_value = 2.2; wv.inputs['Detail'].default_value = 3; wv.inputs['Detail Scale'].default_value = 0.6
    L.new(v, wv.inputs['Vector'])
    col = _ramp(N, L, wv.outputs['Fac'], dark, light, 0.05, 0.95)
    fine = N.new('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = 60; fine.inputs['Detail'].default_value = 2; L.new(v, fine.inputs['Vector'])
    if planks:
        br = N.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value = 1.0; br.inputs['Mortar Size'].default_value = 0.004
        br.inputs['Brick Width'].default_value = 1.8; br.inputs['Row Height'].default_value = 0.15; br.offset = 0.37; br.squash = 1.0
        br.inputs['Color1'].default_value = (1, 1, 1, 1); br.inputs['Color2'].default_value = (0.82, 0.8, 0.78, 1); br.inputs['Mortar'].default_value = (0.25, 0.22, 0.2, 1)
        sw = N.new('ShaderNodeSeparateXYZ'); L.new(_pos(N, L), sw.inputs[0]); cb = N.new('ShaderNodeCombineXYZ'); L.new(sw.outputs['Y'], cb.inputs['X']); L.new(sw.outputs['X'], cb.inputs['Y'])
        L.new(cb.outputs[0], br.inputs['Vector'])
        mul = N.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs['Factor'].default_value = 1.0
        L.new(col, mul.inputs[6]); L.new(br.outputs['Color'], mul.inputs[7]); col = mul.outputs[2]
        nb = _bump(N, L, br.outputs['Fac'], 0.25, 0.003)
        nb = _bump(N, L, wv.outputs['Fac'], 0.04, 0.001, nb)
    else:
        nb = _bump(N, L, wv.outputs['Fac'], 0.06, 0.001)
    L.new(col, b.inputs['Base Color'])
    rr = N.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = rough - 0.08; rr.inputs['To Max'].default_value = rough + 0.1
    L.new(fine.outputs['Fac'], rr.inputs['Value']); L.new(rr.outputs[0], b.inputs['Roughness'])
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.15
    L.new(nb, b.inputs['Normal'])
def fabric(m, color, sheen=0.6, weave=900.0, wrinkle=0.0, rough=0.88):
    N, L, b = _tree(m)
    v = _pos(N, L)
    w1 = N.new('ShaderNodeTexWave'); w1.wave_type = 'BANDS'; w1.bands_direction = 'X'; w1.inputs['Scale'].default_value = weave; L.new(v, w1.inputs['Vector'])
    w2 = N.new('ShaderNodeTexWave'); w2.wave_type = 'BANDS'; w2.bands_direction = 'Z'; w2.inputs['Scale'].default_value = weave; L.new(v, w2.inputs['Vector'])
    w3 = N.new('ShaderNodeTexWave'); w3.wave_type = 'BANDS'; w3.bands_direction = 'Y'; w3.inputs['Scale'].default_value = weave; L.new(v, w3.inputs['Vector'])
    s = N.new('ShaderNodeMath'); s.operation = 'ADD'; L.new(w1.outputs['Fac'], s.inputs[0]); L.new(w2.outputs['Fac'], s.inputs[1])
    s2 = N.new('ShaderNodeMath'); s2.operation = 'ADD'; L.new(s.outputs[0], s2.inputs[0]); L.new(w3.outputs['Fac'], s2.inputs[1])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 25; nz.inputs['Detail'].default_value = 5; L.new(v, nz.inputs['Vector'])
    c0 = tuple(c * 0.86 for c in color); c1 = tuple(min(1, c * 1.06) for c in color)
    L.new(_ramp(N, L, nz.outputs['Fac'], c0, c1, 0.3, 0.7), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough; b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Sheen Roughness'].default_value = 0.4
    nb = _bump(N, L, s2.outputs[0], 0.12, 0.0006)
    if wrinkle:
        wk = N.new('ShaderNodeTexNoise'); wk.inputs['Scale'].default_value = 4.5; wk.inputs['Detail'].default_value = 3; wk.inputs['Distortion'].default_value = 0.6; L.new(v, wk.inputs['Vector'])
        nb = _bump(N, L, wk.outputs['Fac'], wrinkle, 0.02, nb)
    L.new(nb, b.inputs['Normal'])
def marble(m):
    N, L, b = _tree(m); v = _pos(N, L)
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 2.2; nz.inputs['Detail'].default_value = 10; nz.inputs['Distortion'].default_value = 2.5; L.new(v, nz.inputs['Vector'])
    wv = N.new('ShaderNodeTexWave'); wv.inputs['Scale'].default_value = 3.0; wv.inputs['Distortion'].default_value = 14; wv.inputs['Detail'].default_value = 8; L.new(nz.outputs['Color'], wv.inputs['Vector'])
    vein = _ramp(N, L, wv.outputs['Fac'], (0.38, 0.37, 0.36), (0.93, 0.92, 0.9), 0.0, 0.12)
    L.new(vein, b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.1; b.inputs['Coat Weight'].default_value = 0.4
    b.inputs['Subsurface Weight'].default_value = 0.05
def rug(m, c0, c1, pile=0.5):
    N, L, b = _tree(m); v = _pos(N, L)
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 600; nz.inputs['Detail'].default_value = 3; L.new(v, nz.inputs['Vector'])
    big = N.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 6; L.new(v, big.inputs['Vector'])
    L.new(_ramp(N, L, big.outputs['Fac'], c0, c1, 0.35, 0.65), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 1.0; b.inputs['Sheen Weight'].default_value = 0.8
    L.new(_bump(N, L, nz.outputs['Fac'], pile, 0.004), b.inputs['Normal'])
def matte(m, color, rough=0.75, micro=0.03):
    N, L, b = _tree(m); v = _pos(N, L)
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 90; L.new(v, nz.inputs['Vector'])
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough
    L.new(_bump(N, L, nz.outputs['Fac'], micro, 0.002), b.inputs['Normal'])
def newmat(bpy, name): return bpy.data.materials.get(name) or bpy.data.materials.new(name)
def art(bpy, name, palette, seed):
    m = newmat(bpy, name); N, L, b = _tree(m)
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (seed, seed * 0.7, 0); L.new(tc.outputs['UV'], mp.inputs['Vector'])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 2.2; nz.inputs['Detail'].default_value = 8; nz.inputs['Distortion'].default_value = 1.2; L.new(mp.outputs[0], nz.inputs['Vector'])
    r = N.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    e[0].color = (*palette[0], 1); e[1].color = (*palette[-1], 1); e[1].position = 0.75
    for i, c in enumerate(palette[1:-1]): el = e.new(0.35 + 0.2 * i); el.color = (*c, 1)
    L.new(nz.outputs['Fac'], r.inputs[0]); L.new(r.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.55
    br = N.new('ShaderNodeTexNoise'); br.inputs['Scale'].default_value = 140; L.new(mp.outputs[0], br.inputs['Vector']); L.new(_bump(N, L, br.outputs['Fac'], 0.25, 0.002), b.inputs['Normal'])
    return m
def setup(bpy, sc):
    D = bpy.data.materials
    wood(D['Walnut'], (0.11, 0.05, 0.025), (0.3, 0.16, 0.08), 0.42, 30.0)
    wood(D['Wall_Panel'], (0.13, 0.065, 0.03), (0.32, 0.18, 0.09), 0.45, 26.0)
    wood(D['Oak_Floor'], (0.42, 0.29, 0.17), (0.66, 0.5, 0.33), 0.4, 45.0, planks=True, coat=0.15)
    fabric(D['Fabric_Light'], (0.62, 0.57, 0.5), 0.6)
    fabric(D['Cushion_Fabric'], (0.66, 0.62, 0.55), 0.5)
    fabric(D['Fabric_Navy'], (0.035, 0.055, 0.12), 0.7)
    marble(D['Marble'])
    rug(D['Rug'], (0.55, 0.5, 0.43), (0.68, 0.63, 0.55), 0.6)
    rug(D['Carpet'], (0.36, 0.33, 0.29), (0.45, 0.41, 0.36), 0.45)
    matte(D['Ceiling'], (0.78, 0.77, 0.74), 0.8)
    lin = newmat(bpy, 'Linen'); fabric(lin, (0.83, 0.81, 0.77), 0.3, 1300.0, wrinkle=0.18, rough=0.92)
    for nm in ('Mattress', 'Pillow_-5', 'Pillow_5', 'Duvet'):
        o = bpy.data.objects[nm]; o.data.materials.clear(); o.data.materials.append(lin)
    # Weiche Polster: Fasen breiter und runder
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        mats = [m.name for m in o.data.materials]
        bv = next((md for md in o.modifiers if md.type == 'BEVEL'), None)
        if any(m in ('Fabric_Light', 'Fabric_Navy', 'Cushion_Fabric', 'Linen') for m in mats) and bv and len(o.data.vertices) == 8:
            d = sorted(o.dimensions)[0] / 0.09
            bv.width = d * 0.38; bv.segments = 6; bv.limit_method = 'NONE'
            for p in o.data.polygons: p.use_smooth = True
        elif bv and len(o.data.vertices) == 8 and bv.width < 0.15:
            bv.width = max(bv.width, 0.12); bv.segments = 3
    # Wärmeres, weicheres Licht; LED-Leisten weniger grell
    for nd in D['LED_Strip'].node_tree.nodes:
        if nd.type == 'EMISSION': nd.inputs['Strength'].default_value *= 0.45; nd.inputs['Color'].default_value = (1.0, 0.78, 0.55, 1)
    for l in bpy.data.lights:
        if l.type == 'AREA' and l.name != 'HullFill': l.color = (1.0, 0.82, 0.64); l.energy *= 0.8
    props(bpy)
def props(bpy):
    def mat(name, color, rough=0.5, metal=0.0, trans=0.0, emit=None, ior=1.45, sss=0.0):
        m = newmat(bpy, name); N, L, b = _tree(m)
        b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['IOR'].default_value = ior
        if trans: b.inputs['Transmission Weight'].default_value = trans
        if sss: b.inputs['Subsurface Weight'].default_value = sss
        if emit: b.inputs['Emission Color'].default_value = (*emit[0], 1); b.inputs['Emission Strength'].default_value = emit[1]
        return m
    M = dict(glass=mat('P_Glass', (1, 1, 1), 0.0, trans=1.0, ior=1.5), water=mat('P_Water', (0.95, 0.98, 1), 0.0, trans=1.0, ior=1.33),
             wine=mat('P_Wine', (0.55, 0.03, 0.05), 0.02, trans=0.85, ior=1.34), cer=mat('P_Ceramic', (0.9, 0.89, 0.86), 0.12),
             cer2=mat('P_CeramicDark', (0.08, 0.1, 0.13), 0.2), brass=mat('P_Brass', (0.8, 0.6, 0.32), 0.25, 1.0), chrome=mat('P_Chrome', (0.9, 0.9, 0.9), 0.08, 1.0),
             leaf=mat('P_Leaf', (0.08, 0.2, 0.06), 0.55, sss=0.15), trunk=mat('P_Trunk', (0.2, 0.15, 0.1), 0.8), soil=mat('P_Soil', (0.05, 0.035, 0.025), 1.0),
             pot=mat('P_Pot', (0.62, 0.58, 0.52), 0.7), shade=mat('P_Shade', (0.95, 0.9, 0.8), 0.9, emit=((1.0, 0.72, 0.45), 3.0)),
             bottle1=mat('P_Bottle1', (0.08, 0.2, 0.08), 0.05, trans=0.8, ior=1.5), bottle2=mat('P_Bottle2', (0.45, 0.25, 0.05), 0.05, trans=0.8, ior=1.5),
             bottle3=mat('P_Bottle3', (0.85, 0.9, 0.92), 0.02, trans=0.95, ior=1.5), fruit1=mat('P_Lemon', (0.85, 0.65, 0.05), 0.35, sss=0.2),
             fruit2=mat('P_Apple', (0.55, 0.05, 0.03), 0.3, sss=0.1), frame=bpy.data.materials['Walnut'], napkin=bpy.data.materials['Linen'],
             paper=mat('P_Paper', (0.88, 0.86, 0.8), 0.8), flower=mat('P_Flower', (0.9, 0.88, 0.84), 0.6, sss=0.3), choc=mat('P_Coffee', (0.06, 0.03, 0.015), 0.1))
    books = [mat(f'P_Book{i}', c, 0.6) for i, c in enumerate([(0.08, 0.12, 0.2), (0.55, 0.45, 0.3), (0.12, 0.25, 0.22), (0.6, 0.14, 0.1), (0.82, 0.8, 0.74)])]
    def sm(o):
        for p in o.data.polygons: p.use_smooth = True
        return o
    def ob(o, m): o.data.materials.append(m); return sm(o)
    def cyl(x, y, z, r, h, m, v=32): bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=v, location=(x, y, z + h / 2)); return ob(bpy.context.active_object, m)
    def box(x, y, z, sx, sy, sz, m, rot=0.0, bev=0.004):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + sz / 2), rotation=(0, 0, rot)); o = bpy.context.active_object; o.scale = (sx, sy, sz)
        bpy.ops.object.transform_apply(scale=True)
        if bev: b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 2
        return ob(o, m)
    def sphere(x, y, z, r, m, sc=(1, 1, 1)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, z), segments=24, ring_count=12); o = bpy.context.active_object; o.scale = sc; return ob(o, m)
    def glass(x, y, z, fill=None, h=0.15, r=0.036):
        g = cyl(x, y, z, r, h, M['glass'], 24); s = g.modifiers.new('s', 'SOLIDIFY'); s.thickness = 0.0025
        if fill: cyl(x, y, z + 0.004, r - 0.004, h * 0.45, M[fill], 24)
    def wine_glass(x, y, z, fill=True):
        cyl(x, y, z, 0.035, 0.004, M['glass']); cyl(x, y, z, 0.004, 0.1, M['glass'], 12)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.042, location=(x, y, z + 0.15), segments=24, ring_count=12); bw = bpy.context.active_object; bw.scale = (1, 1, 1.25)
        ob(bw, M['glass']); s = bw.modifiers.new('s', 'SOLIDIFY'); s.thickness = 0.002
        if fill: sphere(x, y, z + 0.135, 0.036, M['wine'], (1, 1, 0.6))
    def bottle(x, y, z, m, h=0.3):
        cyl(x, y, z, 0.038, h * 0.7, m, 24); bpy.ops.mesh.primitive_cone_add(radius1=0.038, radius2=0.013, depth=h * 0.15, vertices=24, location=(x, y, z + h * 0.775)); ob(bpy.context.active_object, m)
        cyl(x, y, z + h * 0.85, 0.013, h * 0.15, m, 16)
    def plant(x, y, z, h=1.3, r=0.45, pot_r=0.22):
        cyl(x, y, z, pot_r, 0.42, M['pot'], 40); cyl(x, y, z + 0.4, pot_r - 0.02, 0.01, M['soil'], 32)
        cyl(x, y, z + 0.4, 0.02, h * 0.55, M['trunk'], 10)
        for i in range(140):
            a = R.uniform(0, 6.283); el = R.uniform(-0.6, 1.2); rr = r * R.uniform(0.35, 1.0)
            px = x + math.cos(a) * rr * math.cos(el); py = y + math.sin(a) * rr * math.cos(el); pz = z + 0.4 + h * 0.62 + math.sin(el) * r * 0.75
            bpy.ops.mesh.primitive_uv_sphere_add(radius=0.05, location=(px, py, pz), segments=8, ring_count=4)
            o = bpy.context.active_object; o.scale = (1.0, 0.32, 0.04); o.rotation_euler = (R.uniform(-0.8, 0.8), R.uniform(-0.8, 0.8), R.uniform(0, 6.28)); ob(o, M['leaf'])
    def book_stack(x, y, z, n=3, rot=0.0):
        zz = z
        for i in range(n):
            t = R.uniform(0.025, 0.045); box(x + R.uniform(-0.01, 0.01), y + R.uniform(-0.01, 0.01), zz, 0.17 + R.uniform(0, 0.06), 0.24 + R.uniform(0, 0.05), t, books[R.randrange(5)], rot + R.uniform(-0.15, 0.15), 0.003); zz += t
    def picture(x, y, z, w, h, facing_y, pal, seed):
        d = 0.03
        box(x, y, z - h / 2, w, d, h, M['frame'], 0, 0.006)
        bpy.ops.mesh.primitive_plane_add(size=1, location=(x, y + facing_y * (d / 2 + 0.001), z), rotation=(math.pi / 2, 0, 0)); p = bpy.context.active_object
        p.scale = (w - 0.08, h - 0.08, 1); bpy.ops.object.transform_apply(scale=True); p.data.materials.append(art(bpy, f'P_Art{seed}', pal, seed))
    def lamp(x, y, z, h=0.45):
        cyl(x, y, z, 0.07, 0.02, M['brass']); cyl(x, y, z, 0.01, h * 0.7, M['brass'], 12)
        bpy.ops.mesh.primitive_cone_add(radius1=0.15, radius2=0.1, depth=0.2, vertices=40, location=(x, y, z + h * 0.78), end_fill_type='NOTHING'); o = bpy.context.active_object; ob(o, M['shade'])
        sl = o.modifiers.new('s', 'SOLIDIFY'); sl.thickness = 0.004
        l = bpy.data.lights.new('LampLight', 'POINT'); l.energy = 25; l.color = (1.0, 0.7, 0.42); l.shadow_soft_size = 0.05
        lo = bpy.data.objects.new('LampLight', l); bpy.context.scene.collection.objects.link(lo); lo.location = (x, y, z + h * 0.75)
    SEA = [(0.04, 0.12, 0.2), (0.15, 0.35, 0.45), (0.75, 0.72, 0.65), (0.9, 0.86, 0.78)]
    SAND = [(0.35, 0.25, 0.16), (0.7, 0.58, 0.42), (0.88, 0.84, 0.76), (0.2, 0.3, 0.38)]
    # ---- Salon ----
    box(0.0, -2.05, 2.66, 0.5, 0.32, 0.015, M['cer2'], 0.12, 0.004)                       # Tablett
    for (x, y) in [(-0.12, -2.0), (0.1, -2.1)]: cyl(x, y, 2.675, 0.04, 0.075, M['cer'], 24); cyl(x, y, 2.745, 0.035, 0.002, M['choc'], 24)
    book_stack(-0.28, -1.75, 2.66, 3, 0.3)
    sphere(0.3, -1.8, 2.72, 0.06, M['fruit1'], (1, 1, 0.9))
    book_stack(-0.75, -3.87, 3.05, 4, 0.0); lamp(0.35, -3.87, 3.05)
    plant(-1.85, -0.45, 2.29, 1.2, 0.42); plant(1.85, -4.35, 2.29, 1.0, 0.36, 0.18)
    picture(1.3, -9.12, 3.4, 1.0, 0.7, 1, SEA, 1.3); picture(-1.3, -9.12, 3.4, 0.8, 0.8, 1, SAND, 4.1)
    for (x, y) in [(0.75, -6.05), (1.23, -6.05), (0.75, -4.95), (1.23, -4.95), (0.75, -5.5), (1.23, -5.5)]:
        cyl(x, y, 3.01, 0.13, 0.012, M['cer'], 40); box(x + (0.17 if x > 1 else -0.17), y, 3.01, 0.06, 0.18, 0.012, M['napkin'], 0, 0.003); wine_glass(x + (0.1 if x > 1 else -0.1), y - 0.12, 3.01)
    cyl(0.99, -5.25, 3.01, 0.15, 0.06, M['cer'], 40)
    for i in range(6): sphere(0.99 + R.uniform(-0.07, 0.07), -5.25 + R.uniform(-0.07, 0.07), 3.1, 0.04, M['fruit1' if i % 2 else 'fruit2'])
    for (x, y) in [(1.6, -8.4), (1.65, -8.1)]: bottle(x, y, 3.13, M['bottle3'], 0.26)
    cyl(0.9, -8.3, 3.13, 0.12, 0.05, M['cer'], 40)
    # ---- Skylounge ----
    box(0.27, -3.96, 4.9, 0.55, 0.36, 0.015, M['brass'], 0, 0.004)
    for (x, y) in [(0.12, -4.05), (0.42, -3.9)]: glass(x, y, 4.915, 'wine', 0.11)
    book_stack(0.5, -4.35, 4.9, 2, 0.6)
    for i, (y, m) in enumerate([(-1.85, 'bottle1'), (-1.72, 'bottle2'), (-1.6, 'bottle3'), (-1.48, 'bottle2'), (-1.36, 'bottle1')]): bottle(2.05, y, 5.49, M[m], 0.3 + 0.03 * (i % 2))
    for y in (-1.0, -0.85, -0.7): glass(1.85, y, 5.49, None, 0.12, 0.033)
    cyl(1.85, -1.25, 5.49, 0.09, 0.18, M['chrome'], 32)
    plant(-1.85, -5.15, 4.54, 1.1, 0.38, 0.2)
    lamp(-1.96, -1.6, 4.99, 0.4)
    # ---- Eignerkabine ----
    for i, x in enumerate((-0.55, 0.55)):
        box(x, -2.0, -0.32, 0.55, 0.16, 0.38, M['napkin'], 0.0, 0.06)
    for x, m in ((-0.25, 'Fabric_Navy'), (0.25, 'Fabric_Light')):
        o = box(x, -1.86, -0.32, 0.4, 0.12, 0.32, bpy.data.materials[m], 0.0, 0.05)
    for x in (-1.12, 1.12): lamp(x, -2.03, -0.41, 0.4)
    glass(-1.05, -1.93, -0.41, 'water', 0.12, 0.03)
    cyl(-1.5, 0.75, -0.18, 0.07, 0.18, M['cer'], 32)
    for i in range(5): sphere(-1.5 + R.uniform(-0.04, 0.04), 0.75 + R.uniform(-0.04, 0.04), 0.05 + R.uniform(0, 0.04), 0.04, M['flower'])
    picture(0.0, -2.36, 0.95, 1.5, 0.75, 1, SEA, 7.7)
    book_stack(1.4, 0.55, -0.46, 2, 0.2)
    # ---- Brücke ----
    cyl(0.75, -11.9, 3.2, 0.04, 0.09, M['cer2'], 24); box(-0.85, -11.9, 3.2, 0.3, 0.22, 0.02, M['paper'], 0.15, 0.002)
    for dx in (-0.045, 0.045): bpy.ops.mesh.primitive_cylinder_add(radius=0.03, depth=0.14, vertices=20, location=(0.3 + dx, -11.95, 3.235), rotation=(math.pi / 2, 0, 0.2)); ob(bpy.context.active_object, M['cer2'])
EXPOSE = {'salon': -0.55, 'skylounge': 1.1, 'master': 0.05, 'bridge': 0.2}
