"""Mehr Fotorealismus und Leben: Wolken, feinere See, Tiefenschärfe, Deko an Bord, Boote und Möwen in der Ferne."""
import math, random
from mathutils import Vector
R = random.Random(11)
def mat(bpy, name, color, rough=0.5, metal=0.0, trans=0.0, emit=None, ior=1.45):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal; b.inputs["IOR"].default_value = ior
    if trans: b.inputs["Transmission Weight"].default_value = trans
    if emit: b.inputs["Emission Color"].default_value = (*emit[0], 1); b.inputs["Emission Strength"].default_value = emit[1]
    return m
def add(bpy, ob, m):
    ob.data.materials.append(m)
    for p in ob.data.polygons: p.use_smooth = True
    return ob
def cube(bpy, name, loc, size, m, bevel=0.02, rot=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=(0, 0, rot)); o = bpy.context.active_object; o.name = name
    o.scale = size; bpy.ops.object.transform_apply(scale=True)
    if bevel: bv = o.modifiers.new("b", 'BEVEL'); bv.width = bevel; bv.segments = 3
    return add(bpy, o, m)
def cyl(bpy, name, loc, r, h, m, verts=24):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=verts, location=(loc[0], loc[1], loc[2] + h / 2)); o = bpy.context.active_object; o.name = name
    return add(bpy, o, m)
def glass(bpy, name, x, y, z, M):
    g = cyl(bpy, name, (x, y, z), 0.035, 0.11, M['glass'], 20)
    s = g.modifiers.new("s", 'SOLIDIFY'); s.thickness = 0.003
    cyl(bpy, name + "_wine", (x, y, z + 0.005), 0.031, 0.045, M['drink'], 20)
def setup(bpy, sc, VAR):
    import interior; interior.setup(bpy, sc)
    M = {'towel1': mat(bpy, 'Towel_Navy', (0.03, 0.06, 0.16), 0.95), 'towel2': mat(bpy, 'Towel_Stripe', (0.85, 0.82, 0.74), 0.95),
         'glass': mat(bpy, 'Glass_Clear', (1, 1, 1), 0.02, trans=1.0, ior=1.5), 'drink': mat(bpy, 'Drink_Rose', (0.9, 0.35, 0.3), 0.05, trans=0.9, ior=1.34),
         'bottle': mat(bpy, 'Bottle_Green', (0.05, 0.25, 0.1), 0.05, trans=0.7, ior=1.5), 'book': mat(bpy, 'Book', (0.55, 0.12, 0.08), 0.6),
         'fruit': mat(bpy, 'Fruit', (0.95, 0.55, 0.1), 0.4), 'bowl': mat(bpy, 'Bowl', (0.9, 0.9, 0.88), 0.2), 'sail': mat(bpy, 'Sail', (0.92, 0.92, 0.9), 0.7),
         'boat': mat(bpy, 'Boat_White', (0.85, 0.86, 0.87), 0.3), 'gull': mat(bpy, 'Gull', (0.9, 0.9, 0.9), 0.8), 'cand': mat(bpy, 'Candle', (1, 0.95, 0.85), 0.5, emit=((1.0, 0.6, 0.3), 6.0))}
    # Badetücher auf den Sonnenliegen
    cube(bpy, 'TowelA', (1.45, 11.6, 2.585), (1.0, 1.9, 0.02), M['towel1'], 0.008, 0.04)
    cube(bpy, 'TowelB', (-1.4, 11.3, 2.585), (0.95, 1.7, 0.02), M['towel2'], 0.008, -0.06)
    cube(bpy, 'TowelRoll', (-0.6, 12.4, 2.62), (0.5, 0.18, 0.12), M['towel1'], 0.05)
    cube(bpy, 'BookSun', (1.9, 10.5, 2.6), (0.16, 0.24, 0.03), M['book'], 0.004, 0.5)
    # Aperitif auf dem Achterdeck-Tisch
    for i, (x, y) in enumerate([(-0.3, 1.3), (0.35, 1.25), (0.2, 2.05), (-0.4, 2.0)]): glass(bpy, f'GlassAft{i}', x, y, 2.93, M)
    cyl(bpy, 'BottleAft', (0.0, 1.7, 2.93), 0.04, 0.3, M['bottle'])
    cyl(bpy, 'BowlAft', (-0.05, 1.05, 2.93), 0.13, 0.06, M['bowl'], 32)
    for i in range(5):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.035, location=(-0.05 + R.uniform(-0.07, 0.07), 1.05 + R.uniform(-0.07, 0.07), 3.0)); add(bpy, bpy.context.active_object, M['fruit'])
    # Segelboote und Motorboote am Horizont
    for i, (x, y, rot) in enumerate([(380, -620, 0.4), (-520, -380, 1.2), (650, 240, 2.1), (-300, 700, 0.9), (900, -900, 2.8), (-850, -950, 0.2)]):
        cube(bpy, f'FarHull{i}', (x, y, 0.4), (3.2, 12.0, 1.4), M['boat'], 0.3, rot)
        bpy.ops.mesh.primitive_cone_add(vertices=3, radius1=4.0, depth=14.0, location=(x, y, 8.0), rotation=(0, 0, rot)); s = bpy.context.active_object
        s.scale = (0.08, 1.0, 1.0); add(bpy, s, M['sail'])
    for i, (x, y, rot) in enumerate([(-160, -260, 0.7), (240, 420, 2.4)]):
        cube(bpy, f'FarMotor{i}', (x, y, 0.5), (4.0, 16.0, 1.8), M['boat'], 0.4, rot)
        cube(bpy, f'FarMotorTop{i}', (x, y, 1.9), (2.8, 7.0, 1.4), M['boat'], 0.3, rot)
    # Möwen
    for i in range(7):
        x, y, z = R.uniform(-30, 45), R.uniform(-70, 20), R.uniform(14, 28)
        for sgn in (-1, 1):
            cube(bpy, f'Gull{i}_{sgn}', (x + sgn * 0.32, y, z + 0.05), (0.62, 0.12, 0.02), M['gull'], 0.0, 0)
            g = bpy.context.active_object; g.rotation_euler = (0, sgn * -0.35, R.uniform(0, 6.28))
    # Feinere See, etwas lebhafter
    om = bpy.data.objects['Ocean'].modifiers['Ocean']; om.resolution = 18; om.choppiness = 1.5; om.wave_scale = 0.55
    # Wolken am Himmel: Rauschen über der Horizontebene, mit dem Himmel gemischt
    wt = sc.world.node_tree; N, L = wt.nodes, wt.links
    bg = N['Background']; skyn = [n for n in N if n.type == 'TEX_SKY'][0]
    tc = N.new('ShaderNodeTexCoord'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Generated'], sep.inputs[0])
    dz = N.new('ShaderNodeMath'); dz.operation = 'MAXIMUM'; dz.inputs[1].default_value = 0.02; L.new(sep.outputs['Z'], dz.inputs[0])
    comb = N.new('ShaderNodeCombineXYZ')
    for ax in ('X', 'Y'):
        dv = N.new('ShaderNodeMath'); dv.operation = 'DIVIDE'; L.new(sep.outputs[ax], dv.inputs[0]); L.new(dz.outputs[0], dv.inputs[1]); L.new(dv.outputs[0], comb.inputs[ax])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.6; nz.inputs['Detail'].default_value = 12; nz.inputs['Roughness'].default_value = 0.62
    L.new(comb.outputs[0], nz.inputs['Vector'])
    ramp = N.new('ShaderNodeMapRange'); ramp.inputs['From Min'].default_value = 0.40; ramp.inputs['From Max'].default_value = 0.64; L.new(nz.outputs['Fac'], ramp.inputs['Value'])
    hor = N.new('ShaderNodeMapRange'); hor.inputs['From Min'].default_value = 0.02; hor.inputs['From Max'].default_value = 0.2; L.new(sep.outputs['Z'], hor.inputs['Value'])
    cov = N.new('ShaderNodeMath'); cov.operation = 'MULTIPLY'; L.new(ramp.outputs[0], cov.inputs[0]); L.new(hor.outputs[0], cov.inputs[1])
    amt = N.new('ShaderNodeMath'); amt.operation = 'MULTIPLY'; amt.name = 'CloudAmount'; amt.inputs[1].default_value = 0.75; L.new(cov.outputs[0], amt.inputs[0])
    # Wolkenfarbe: vom Himmel selbst abgeleitet (aufgehellt), damit sie zur Tageszeit passen
    bw = N.new('ShaderNodeRGBToBW'); L.new(skyn.outputs[0], bw.inputs[0])
    de = N.new('ShaderNodeMix'); de.data_type = 'RGBA'; de.inputs['Factor'].default_value = 0.55
    L.new(skyn.outputs[0], de.inputs[6]); L.new(bw.outputs[0], de.inputs[7])
    br = N.new('ShaderNodeMix'); br.data_type = 'RGBA'; br.blend_type = 'MULTIPLY'; br.inputs['Factor'].default_value = 1.0
    L.new(de.outputs[2], br.inputs[6]); br.inputs[7].default_value = (1.7, 1.65, 1.6, 1)
    mixc = N.new('ShaderNodeMix'); mixc.data_type = 'RGBA'; L.new(amt.outputs[0], mixc.inputs['Factor'])
    L.new(skyn.outputs[0], mixc.inputs[6]); L.new(br.outputs[2], mixc.inputs[7])
    L.new(mixc.outputs[2], bg.inputs['Color'])
    sc['cloud_node'] = amt.name
    sc.cycles.max_bounces = 12; sc.cycles.transmission_bounces = 12
    sc.render.film_transparent = False
DOF = {'hero': 54.0, 'stern': 50.0, 'pool': 9.5, 'aerial': 60.0, 'night': 38.0, 'bridge': 3.2, 'salon': 3.5, 'skylounge': 3.2, 'master': 2.2}
FST = {'hero': 5.6, 'stern': 5.6, 'pool': 4.0, 'aerial': 8.0, 'night': 4.0, 'bridge': 2.8, 'salon': 3.2, 'skylounge': 2.8, 'master': 2.8}
def per_shot(bpy, sc, name):
    import interior
    if name in interior.EXPOSE: sc.view_settings.exposure = interior.EXPOSE[name]
    cam = sc.camera.data
    cam.dof.use_dof = name in DOF
    if name in DOF: cam.dof.focus_distance = DOF[name]; cam.dof.aperture_fstop = FST[name]
    amt = sc.world.node_tree.nodes[sc['cloud_node']]
    amt.inputs[1].default_value = {'night': 0.25, 'master': 0.25, 'hull': 0.0}.get(name, 0.75)
    vis_far = name in ('hero', 'aerial', 'stern', 'night', 'pool', 'skylounge', 'bridge')
    for o in bpy.data.objects:
        if o.name.startswith(('FarHull', 'FarMotor', 'Gull')) or (o.data and getattr(o.data, 'materials', None) and len(o.data.materials) and o.data.materials[0].name == 'Sail'):
            o.hide_render = not vis_far or (o.name.startswith('Gull') and name in ('night', 'master'))
