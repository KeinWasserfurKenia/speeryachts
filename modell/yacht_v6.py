"""Yacht v3: keeps the user's Tinkercad design (superstructure taken from the OBJ as is),
replaces only the hull/deck with a refined hull that follows the original outline,
adds realistic detail, renders, and writes a deck plan from the same numbers.

Model units: millimetres of the original (local). Everything hangs under an empty scaled S.
Bow -> -Y, stern -> +Y, +X = port (Backbord), -X = starboard. Waterline = local z 0.
"""
import bpy, bmesh, sys, math, base64, os
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index("--") + 1:]
OBJ, OUT, MODE = argv[0], argv[1], argv[2]
SHOT_LIST = argv[3].split(",") if len(argv) > 3 else ["hero", "aerial", "stern", "profile"]
VAR = argv[4] if len(argv) > 4 else "A"          # A = Halbgleiter (4-m-Pool), B = Verdraenger (6-m-Pool)
LOG = open(OUT + f"/{VAR}_log.txt", "w")
def log(*a): LOG.write(" ".join(map(str, a)) + "\n"); LOG.flush()

S = 0.09            # 1 mm model = 9 cm  -> LOA 36.5 m, beam 6.3 m, deck heights 2.25 m
CX = -15.0          # centre line of the original (x from -50 to 20)
def lerp(a, b, f): return a + (b - a) * f
def clamp(v, a, b): return max(a, min(b, v))
def sstep(u): u = clamp(u, 0, 1); return u * u * (3 - 2 * u)

# ------------------------------------------------------------ hull shape (follows the OBJ)
Y_TIP, Y_WLTIP, Y_STERN_TOP, Y_TRANS, Y_PLAT = -214.0, -207.0, 146.0, 176.0, 191.0
WB = (7.5 / S / 2) / 35.0      # hull widened from 6.3 m to 7.5 m, superstructure unchanged
PW = 22.2 if VAR == "A" else 33.3                    # pool half-width: 4.0 m / 6.0 m
DR = (12.5, 9.0) if VAR == "A" else (19.0, 12.0)     # deadrise amidships, extra towards the bow (deg)
TK = -19.0                                           # canoe body draft amidships (1.71 m)
def hd0(y):
    if y <= Y_TIP: return 0.0
    if y <= -149: return 20.0 * ((y - Y_TIP) / 65.0) ** 0.8
    if y <= -89: return lerp(20.0, 35.0, sstep((y + 149) / 60.0) * 0.6 + 0.4 * (y + 149) / 60.0)
    return 35.0
def hd(y): return hd0(y) * WB   # deck half-width
def hw0(y):  # waterline half-width (tiny flare above)
    if y <= Y_WLTIP: return 0.0
    if y <= -149: return min(hd(y), WB * 20.0 * ((y - Y_WLTIP) / 58.0) ** 0.75)
    return max(0.0, hd(y) - 0.9 * sstep((y + 149) / 60.0))
def zs(y):   # sheer height (rounded stern quarters)
    if y <= Y_STERN_TOP: return 25.0
    u = clamp((y - Y_STERN_TOP) / 30.0, 0, 1)
    return 2.0 + 23.0 * math.sqrt(max(0.0, 1 - u * u))
def zk(y):   # keel line (canoe body)
    if y <= Y_WLTIP: return 25.0 * (Y_WLTIP - y) / (Y_WLTIP - Y_TIP)
    if y <= -120: return TK * (1 - (1 - (y - Y_WLTIP) / 87.0) ** 2)
    if y <= 100: return TK
    return lerp(TK, -12.0 if VAR == "A" else -14.0, (y - 100) / 76.0)
def ring(y):
    """hard-chine section: straight bottom with deadrise up to the chine, flared topside above"""
    k = zk(y); d = hd(y); top = zs(y)
    wc = 0.97 * hw0(y)
    bow = clamp((-60.0 - y) / 140.0, 0, 1)
    dr = math.radians(DR[0] + DR[1] * bow)
    zc = min(k + wc * math.tan(dr), top - 1.0)
    if VAR == "A": zc = min(zc, lerp(-1.5, 4.0, bow))      # planing hull: chine near the waterline
    zc = max(zc, k + 0.2)
    half = [(d, top), (lerp(wc, d, 0.6), lerp(zc, top, 0.5)), (wc, zc), (0.5 * wc, lerp(k, zc, 0.5))]
    return half, k
def x_at_z(y, z):
    half, k = ring(y)
    pts = [(0.0, k)] + list(reversed(half))
    if z <= k: return 0.0
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        if z0 <= z <= z1 and z1 > z0: return lerp(x0, x1, (z - z0) / (z1 - z0))
    return pts[-1][0]

# ------------------------------------------------------------ layout (mm, from the OBJ)
REC_Y0, REC_Y1, REC_Z = 36.0, 106.0, 10.0           # sunken aft lounge
TBL = (-20.0, -10.0, 36.0, 106.0, 19.0)              # long table block in the lounge
HOUSE = [(-139, -18.7, 18.7), (-99, -25, 25), (1, -25, 25)]   # main deck house footprint (y, dx0, dx1)
UPPER_Y0, UPPER_Y1, ROOF_AFT = -127.8, 1.0, 21.0
TERR_Y0, TERR_Y1 = -119.0, -79.0
Z_LD = -11.0                                         # lower deck floor

# ================================================================= scene
if MODE != "plan":
    bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
COL = sc.collection
root = bpy.data.objects.new("Yacht", None); COL.objects.link(root)
root.scale = (S, S, S); root.location = (-CX * S, 0, 0)
def new_obj(name, data):
    ob = bpy.data.objects.new(name, data); COL.objects.link(ob); ob.parent = root; return ob

# ---------------- materials ----------------
def mat_p(name, color, rough=0.3, metal=0.0, coat=0.0, sheen=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal; b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.03
    if sheen: b.inputs["Sheen Weight"].default_value = sheen
    m.diffuse_color = (*color, 1)
    return m
def m_op(N, L, op, a, b):
    m = N.new("ShaderNodeMath"); m.operation = op
    for i, s in enumerate((a, b)):
        if isinstance(s, (int, float)): m.inputs[i].default_value = s
        else: L.new(s, m.inputs[i])
    return m.outputs[0]
def band(N, L, sock, lo, hi, soft):
    a = N.new("ShaderNodeMapRange"); a.interpolation_type = 'SMOOTHSTEP'
    a.inputs["From Min"].default_value = lo - soft; a.inputs["From Max"].default_value = lo + soft; L.new(sock, a.inputs["Value"])
    b = N.new("ShaderNodeMapRange"); b.interpolation_type = 'SMOOTHSTEP'
    b.inputs["From Min"].default_value = hi + soft; b.inputs["From Max"].default_value = hi - soft; L.new(sock, b.inputs["Value"])
    return m_op(N, L, 'MULTIPLY', a.outputs[0], b.outputs[0])
def glass_node(N, tint=(0.36, 0.43, 0.45)):
    """thin architectural glass: tinted see-through + fresnel reflection (works on single faces)"""
    L = N.id_data.links
    tr = N.new("ShaderNodeBsdfTransparent"); tr.inputs["Color"].default_value = (*tint, 1)
    gl = N.new("ShaderNodeBsdfGlossy"); gl.inputs["Roughness"].default_value = 0.015
    gl.inputs["Color"].default_value = (1, 1, 1, 1)
    fr = N.new("ShaderNodeFresnel"); fr.inputs["IOR"].default_value = 1.52
    mx = N.new("ShaderNodeMixShader")
    L.new(fr.outputs[0], mx.inputs[0]); L.new(tr.outputs[0], mx.inputs[1]); L.new(gl.outputs[0], mx.inputs[2])
    return mx
def obj_xyz(N, L):
    tc = N.new("ShaderNodeTexCoord"); sp = N.new("ShaderNodeSeparateXYZ"); L.new(tc.outputs["Object"], sp.inputs[0]); return sp

HULL_WINDOWS = [(-168, -160), (-157, -149), (-112, -100), (-90, -70), (-58, -38), (-14, 24)]
M_HULL = mat_p("Hull_Navy", (0.012, 0.025, 0.055), rough=0.16, metal=0.5, coat=1.0)
N, L = M_HULL.node_tree.nodes, M_HULL.node_tree.links
sp = obj_xyz(N, L)
ysum = None
for a, b_ in HULL_WINDOWS:
    yb = band(N, L, sp.outputs["Y"], a, b_, 0.3)
    ysum = yb if ysum is None else m_op(N, L, 'ADD', ysum, yb)
win = m_op(N, L, 'MULTIPLY', band(N, L, sp.outputs["Z"], 5.0, 9.5, 0.12), ysum)
boot = band(N, L, sp.outputs["Z"], -40.0, 1.3, 0.08)
bootb = N.new("ShaderNodeBsdfPrincipled"); bootb.inputs["Base Color"].default_value = (0.02, 0.02, 0.022, 1); bootb.inputs["Roughness"].default_value = 0.35
mx1 = N.new("ShaderNodeMixShader"); L.new(boot, mx1.inputs[0]); L.new(N["Principled BSDF"].outputs[0], mx1.inputs[1]); L.new(bootb.outputs[0], mx1.inputs[2])
mx2 = N.new("ShaderNodeMixShader"); L.new(win, mx2.inputs[0]); L.new(mx1.outputs[0], mx2.inputs[1]); L.new(glass_node(N).outputs[0], mx2.inputs[2])
L.new(mx2.outputs[0], N["Material Output"].inputs["Surface"])

M_WHITE = mat_p("Gelcoat_White", (0.84, 0.85, 0.85), rough=0.2, coat=0.5)
M_STEEL = mat_p("Stainless", (0.86, 0.87, 0.89), rough=0.1, metal=1.0)
M_CUSH = mat_p("Cushion_Fabric", (0.78, 0.75, 0.69), rough=0.85, sheen=0.4)
M_DARK = mat_p("Black", (0.02, 0.02, 0.02), rough=0.4)
M_GLASS = bpy.data.materials.new("Tinted_Glass"); M_GLASS.use_nodes = True; M_GLASS.diffuse_color = (0.03, 0.04, 0.05, 1)
N, L = M_GLASS.node_tree.nodes, M_GLASS.node_tree.links
N.remove(N["Principled BSDF"]); L.new(glass_node(N).outputs[0], N["Material Output"].inputs["Surface"])

# superstructure white with glass bands (lower house + sky lounge)
M_SUP = mat_p("Superstructure", (0.86, 0.87, 0.87), rough=0.2, coat=0.6)
N, L = M_SUP.node_tree.nodes, M_SUP.node_tree.links
sp = obj_xyz(N, L)
lower = m_op(N, L, 'MULTIPLY', band(N, L, sp.outputs["Z"], 29.0, 46.5, 0.12), band(N, L, sp.outputs["Y"], -140, 3, 0.3))
upper = m_op(N, L, 'MULTIPLY', band(N, L, sp.outputs["Z"], 53.5, 72.0, 0.12), band(N, L, sp.outputs["Y"], -80.5, 25, 0.3))
wm = m_op(N, L, 'MINIMUM', m_op(N, L, 'ADD', lower, upper), 1.0)
mx = N.new("ShaderNodeMixShader"); L.new(wm, mx.inputs[0]); L.new(N["Principled BSDF"].outputs[0], mx.inputs[1]); L.new(glass_node(N).outputs[0], mx.inputs[2])
L.new(mx.outputs[0], N["Material Output"].inputs["Surface"])

def teak_mat():
    m = bpy.data.materials.new("Teak"); m.use_nodes = True; m.diffuse_color = (0.5, 0.32, 0.17, 1)
    N, L = m.node_tree.nodes, m.node_tree.links; b = N["Principled BSDF"]
    tc = N.new("ShaderNodeTexCoord"); mp = N.new("ShaderNodeMapping"); mp.inputs["Rotation"].default_value = (0, 0, math.radians(90))
    L.new(tc.outputs["Object"], mp.inputs[0])
    br = N.new("ShaderNodeTexBrick"); br.offset = 0.37
    br.inputs["Scale"].default_value = 1.0; br.inputs["Mortar Size"].default_value = 0.07
    br.inputs["Brick Width"].default_value = 27.0; br.inputs["Row Height"].default_value = 1.3
    br.inputs["Color1"].default_value = (0.42, 0.25, 0.12, 1); br.inputs["Color2"].default_value = (0.55, 0.35, 0.18, 1)
    br.inputs["Mortar"].default_value = (0.03, 0.025, 0.02, 1); L.new(mp.outputs[0], br.inputs["Vector"])
    nz = N.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 3.0; nz.inputs["Detail"].default_value = 8
    mp2 = N.new("ShaderNodeMapping"); mp2.inputs["Scale"].default_value = (3.6, 0.14, 1.0)
    L.new(tc.outputs["Object"], mp2.inputs[0]); L.new(mp2.outputs[0], nz.inputs["Vector"])
    mc = N.new("ShaderNodeMix"); mc.data_type = 'RGBA'; mc.blend_type = 'MULTIPLY'; mc.inputs["Factor"].default_value = 0.35
    L.new(br.outputs["Color"], mc.inputs[6]); L.new(nz.outputs["Fac"], mc.inputs[7]); L.new(mc.outputs[2], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.6
    bp = N.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.3; bp.inputs["Distance"].default_value = 0.02
    L.new(br.outputs["Fac"], bp.inputs["Height"]); L.new(bp.outputs[0], b.inputs["Normal"])
    return m
M_TEAK = teak_mat()

# ---------------- helpers ----------------
def mesh_from(name, verts, faces, mats, idx=None, smooth=False, merge=1e-4):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.validate()
    for m in mats: me.materials.append(m)
    if idx is not None:
        for p, i in zip(me.polygons, idx): p.material_index = i
    ob = new_obj(name, me)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=merge); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = smooth
    return ob
def smooth_by_angle(ob, deg=32):
    for p in ob.data.polygons: p.use_smooth = True
    try:
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(deg))
    except Exception as e: log("smooth fail", e)
def add_bevel(ob, w, seg=3, ang=35):
    bv = ob.modifiers.new("Bevel", 'BEVEL'); bv.width = w; bv.segments = seg; bv.limit_method = 'ANGLE'
    bv.angle_limit = math.radians(ang); bv.use_clamp_overlap = True; bv.harden_normals = True
def box(name, x0, x1, y0, y1, z0, z1, mat, top=None, bevel=0.25):
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    ob = mesh_from(name, v, f, [mat] + ([top] if top else []))
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    if top:
        for p in ob.data.polygons:
            if p.normal.z > 0.9: p.material_index = 1
    if bevel: add_bevel(ob, bevel, 3, 30)
    return ob
def cyl(name, p1, p2, r, mat, verts=12):
    p1, p2 = Vector(p1), Vector(p2); d = p2 - p1
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r, depth=d.length)
    bm.to_mesh(me); bm.free()
    ob = new_obj(name, me); me.materials.append(mat)
    ob.location = (p1 + p2) / 2; ob.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    for p in me.polygons: p.use_smooth = True
    return ob
def tube(name, pts, r, mat):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 3; cu.use_fill_caps = True
    s = cu.splines.new('POLY'); s.points.add(len(pts) - 1)
    for i, p in enumerate(pts): s.points[i].co = (*p, 1)
    ob = new_obj(name, cu); cu.materials.append(mat); return ob

if MODE != "plan":
    # ---------------- superstructure: the user's own geometry above the deck ----------------
    bpy.ops.wm.obj_import(filepath=OBJ, forward_axis='Y', up_axis='Z')
    sup = bpy.context.selected_objects[0]; sup.name = "Superstructure"; sup.parent = root
    me = sup.data; me.materials.clear()
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.005)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-4,
                           plane_co=(0, 0, 25.05), plane_no=(0, 0, 1), clear_inner=True)
    for v in bm.verts:
        if v.co.z < 25.1: v.co.z = 24.0            # sink the cut edge into the new deck
    # remove the two partition walls in the open forward lounge on the upper deck
    def in_wall(co):
        return (-118.2 <= co.y <= -78.9 and 49.9 <= co.z <= 60.1 and
                (-25.05 <= co.x <= -23.95 or -6.05 <= co.x <= -4.95))
    gone = [f for f in bm.faces if all(in_wall(v.co) for v in f.verts) and f.calc_center_median().y < -79.5]
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    log("partition faces removed", len(gone))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    for m in (M_SUP, M_WHITE, M_GLASS, M_TEAK, M_CUSH): me.materials.append(m)
    SUPI, WHITEI, GLASSI, TEAKI, CUSHI = range(5)
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    bvh = BVHTree.FromBMesh(bm)
    cnt = [0] * 5
    for f in bm.faces:
        c = f.calc_center_median(); n = f.normal.copy(); z = c.z
        ext = bvh.ray_cast(c + n * 0.05, n, 1000)[0] is None
        if not ext and bvh.ray_cast(c - n * 0.05, -n, 1000)[0] is None:
            n = -n; ext = True
        if 0.2 < n.z < 0.86 and n.y < -0.4 and 34 <= z <= 50.5 and ext: mi = GLASSI
        elif n.y > 0.9 and -0.5 < c.y < 2.5 and z < 50: mi = GLASSI          # aft salon wall: full glass doors
        elif n.y < -0.9 and abs(c.y + 79) < 1.0 and 50 < z < 75: mi = SUPI   # sky lounge front window
        elif z > 75.6: mi = WHITEI
        elif n.z > 0.7:
            if abs(z - 35) < 0.6: mi = CUSHI
            elif 49 < z < 51: mi = TEAKI
            else: mi = WHITEI
        elif 0.2 < n.z <= 0.7 and n.y < -0.2 and 34 <= z <= 50.5 and ext: mi = GLASSI
        elif abs(n.z) <= 0.2: mi = SUPI if ext else WHITEI
        else: mi = WHITEI
        f.material_index = mi; cnt[mi] += 1
    bm.to_mesh(me); bm.free()
    log("superstructure faces", cnt)
    for p in me.polygons: p.use_smooth = False
    add_bevel(sup, 0.22, 3, 35)
    sup.modifiers.new("WN", 'WEIGHTED_NORMAL').keep_sharp = True
    for xa in (-25.3, -6.3):                        # close the floor where the walls stood
        box(f"LoungeFloorPatch_{xa}", xa, xa + 1.6, -117.2, -79.0, 49.6, 50.08, M_TEAK, bevel=0)

    # ---------------- hull ----------------
    ys = sorted(set([Y_TIP + i * 0.5 for i in range(15)] + [lerp(-207, 146, i / 140) for i in range(141)] +
                    [lerp(146, Y_TRANS, i / 24) for i in range(25)] + [36.0, 106.0]))
    verts, faces = [], []
    rn = None
    for y in ys:
        half, k = ring(y)
        r = [(CX - x, y, z) for (x, z) in half] + [(CX, y, k)] + [(CX + x, y, z) for (x, z) in reversed(half)]
        rn = len(r); verts += r
    for i in range(len(ys) - 1):
        for j in range(rn - 1):
            a = i * rn + j; faces.append((a, a + 1, a + rn + 1, a + rn))
    faces.append(tuple((len(ys) - 1) * rn + j for j in range(rn)))     # transom under the platform
    hull = mesh_from("Hull", verts, faces, [M_HULL], merge=1e-3)
    hull.data.update()
    sidef = [p for p in hull.data.polygons if abs(p.center.y) < 3 and p.center.x > CX + 20]
    if sidef and sidef[0].normal.x < 0: hull.data.flip_normals(); log("flipped hull")
    smooth_by_angle(hull, 25)
    hull.modifiers.new("Solid", 'SOLIDIFY').thickness = 0.4

    # ---------------- underwater appendages per variant ----------------
    M_BRONZE = mat_p("Propeller_Bronze", (0.72, 0.48, 0.25), rough=0.25, metal=1.0)
    M_ANTI = mat_p("Antifouling", (0.03, 0.03, 0.035), rough=0.6)
    def prop(name, x, y, z, r):
        cyl(name + "_hub", (x, y - 1.6, z), (x, y + 1.6, z), r * 0.22, M_BRONZE, 20)
        for i in range(4):
            a = math.radians(45 + 90 * i)
            bl = box(f"{name}_blade{i}", -0.35, 0.35, -r * 0.18, r * 0.18, 0, r, M_BRONZE, bevel=0.15)
            bl.location = (x, y, z); bl.rotation_euler = (0, a, 0)
    def bottom_z(y, dx):
        half, k = ring(y); pts = [(0.0, k)] + list(reversed(half))
        for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
            if x0 <= abs(dx) <= x1 and x1 > x0: return lerp(z0, z1, (abs(dx) - x0) / (x1 - x0))
        return k
    if VAR == "A":
        shafts = [(-15.0, 5.0), (0.0, 5.0), (15.0, 5.0)]           # 3 x 1939 kW, props 1.1 m
        for i, (dx, r) in enumerate(shafts):
            yp = 150.0 if dx else 140.0; zp = bottom_z(yp, dx) - r - 0.6
            cyl(f"Shaft_{i}", (CX + dx, 100.0, bottom_z(100.0, dx) - 0.3), (CX + dx, yp, zp), 0.45, M_STEEL, 12)
            prop(f"Prop_{i}", CX + dx, yp, zp, r)
            box(f"Rudder_{i}", CX + dx - 0.35, CX + dx + 0.35, yp + 6, yp + 13, zp - 4, bottom_z(yp + 9, dx) + 0.5, M_ANTI, bevel=0.2)
            box(f"StrutA_{i}", CX + dx - 0.3, CX + dx + 0.3, yp - 9, yp - 7, zp, bottom_z(yp - 8, dx) + 0.5, M_STEEL, bevel=0.1)
    else:
        # ballast keel (30 t) down to 2.38 m, two shafts with 1.3 m props
        kv, kf = [], []
        prof = [(-80.0, -19.0), (-55.0, -26.4), (45.0, -26.4), (75.0, -19.0)]
        for (yk, zb) in prof:
            kv += [(CX - 1.8, yk, zb), (CX + 1.8, yk, zb), (CX - 1.8, yk, -15.0), (CX + 1.8, yk, -15.0)]
        for i in range(len(prof) - 1):
            a = 4 * i
            kf += [(a, a + 4, a + 5, a + 1), (a, a + 2, a + 6, a + 4), (a + 1, a + 5, a + 7, a + 3)]
        kf += [(0, 1, 3, 2), (12, 14, 15, 13)]
        kl = mesh_from("BallastKeel", kv, kf, [M_ANTI], merge=1e-3)
        bmk = bmesh.new(); bmk.from_mesh(kl.data); bmesh.ops.recalc_face_normals(bmk, faces=bmk.faces); bmk.to_mesh(kl.data); bmk.free()
        add_bevel(kl, 0.6, 3, 30)
        for i, dx in enumerate((-11.0, 11.0)):
            yp = 146.0; r = 7.2; zp = bottom_z(yp, dx) - r - 0.6
            cyl(f"Shaft_{i}", (CX + dx, 95.0, bottom_z(95.0, dx) - 0.3), (CX + dx, yp, zp), 0.5, M_STEEL, 12)
            prop(f"Prop_{i}", CX + dx, yp, zp, r)
            box(f"Rudder_{i}", CX + dx - 0.4, CX + dx + 0.4, yp + 6, yp + 15, zp - 5, bottom_z(yp + 10, dx) + 0.5, M_ANTI, bevel=0.2)
            box(f"StrutA_{i}", CX + dx - 0.3, CX + dx + 0.3, yp - 10, yp - 8, zp, bottom_z(yp - 9, dx) + 0.5, M_STEEL, bevel=0.1)

    # ---------------- deck (teak) with the sunken lounge opening ----------------
    dv, df, NX = [], [], 12
    dys = [y for y in ys if y <= Y_STERN_TOP]
    for y in dys:
        d = hd(y)
        for k in range(NX + 1): dv.append((CX - d + 2 * d * k / NX, y, 25.0))
    for i in range(len(dys) - 1):
        if REC_Y0 <= (dys[i] + dys[i + 1]) / 2 <= REC_Y1: continue
        for k in range(NX):
            a = i * (NX + 1) + k; df.append((a, a + 1, a + NX + 2, a + NX + 1))
    mesh_from("Deck", dv, df, [M_TEAK], merge=1e-3)
    # rounded stern quarters + inner walls, central stairs down to the platform
    sys_ = [y for y in ys if y >= Y_STERN_TOP]
    for side in (-1, 1):
        qv, qf, wv, wf = [], [], [], []
        for y in sys_:
            for k in range(5):
                x = CX + side * lerp(15.0, hd(y), k / 4); qv.append((x, y, zs(y)))
            ramp = 25.0 - 23.0 * (y - Y_STERN_TOP) / 30.0
            wv += [(CX + side * 15.0, y, zs(y)), (CX + side * 15.0, y, ramp)]
        for i in range(len(sys_) - 1):
            for k in range(4):
                a = i * 5 + k; qf.append((a, a + 1, a + 6, a + 5))
            a = 2 * i; wf.append((a, a + 2, a + 3, a + 1))
        mesh_from(f"SternQuarter_{side}", qv, qf, [M_TEAK], smooth=True, merge=1e-3)
        mesh_from(f"SternWall_{side}", wv, wf, [M_WHITE], merge=1e-3)
    for i in range(8):
        y0 = Y_STERN_TOP + 3.75 * i; top = 25.0 - 2.875 * (i + 1)
        box(f"SternStep_{i}", CX - 15, CX + 15, y0, y0 + 3.75, 1.5, top, M_WHITE, top=M_TEAK, bevel=0.15)
    box("SwimPlatform", CX - hd(170) + 1.5, CX + hd(170) - 1.5, 172, Y_PLAT, 0.2, 2.0, M_WHITE, top=M_TEAK, bevel=0.3)

    # rub rail
    for side in (-1, 1):
        pts = [(CX + side * (hd(y) + 0.25), y, zs(y) - 1.0) for y in ys if y > Y_TIP + 1 and y < Y_TRANS - 1]
        tube(f"RubRail_{side}", pts, 0.38, M_STEEL)

    # ---------------- full-beam pool with liftable catwalk ----------------
    M_TILE = bpy.data.materials.new("Pool_Tiles"); M_TILE.use_nodes = True; M_TILE.diffuse_color = (0.55, 0.8, 0.82, 1)
    N, L = M_TILE.node_tree.nodes, M_TILE.node_tree.links; b = N["Principled BSDF"]
    tc = N.new("ShaderNodeTexCoord"); br = N.new("ShaderNodeTexBrick"); br.offset = 0.0
    br.inputs["Scale"].default_value = 1.0; br.inputs["Mortar Size"].default_value = 0.02
    br.inputs["Brick Width"].default_value = 0.28; br.inputs["Row Height"].default_value = 0.28
    br.inputs["Color1"].default_value = (0.42, 0.72, 0.76, 1); br.inputs["Color2"].default_value = (0.55, 0.82, 0.84, 1)
    br.inputs["Mortar"].default_value = (0.85, 0.88, 0.88, 1)
    vm = N.new("ShaderNodeVectorMath"); vm.operation = 'ADD'; L.new(tc.outputs["Object"], vm.inputs[0])
    L.new(vm.outputs[0], br.inputs["Vector"]); L.new(br.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.15
    POOL_Z = 23.6
    box("PoolFloor", CX - PW - 1.1, CX + PW + 1.1, REC_Y0, REC_Y1, 8.5, REC_Z, M_TILE, bevel=0)
    for side in (-1, 1):
        box(f"PoolLiner_{side}", CX + side * (PW + 0.5) - 0.4, CX + side * (PW + 0.5) + 0.4, REC_Y0, REC_Y1, REC_Z, 25.0, M_TILE, bevel=0)
    box("PoolWallF", CX - PW - 1.1, CX + PW + 1.1, REC_Y0 - 0.6, REC_Y0, 9.0, 25.0, M_TILE, bevel=0)
    box("PoolWallA", CX - PW - 1.1, CX + PW + 1.1, REC_Y1, REC_Y1 + 0.6, 9.0, 25.0, M_TILE, bevel=0)
    # coping (teak edge) around the pool
    box("PoolCopingF", CX - PW - 1.3, CX + PW + 1.3, REC_Y0 - 1.6, REC_Y0 + 0.2, 25.0, 25.35, M_WHITE, bevel=0.1)
    box("PoolCopingA", CX - PW - 1.3, CX + PW + 1.3, REC_Y1 - 0.2, REC_Y1 + 1.6, 25.0, 25.35, M_WHITE, bevel=0.1)
    # entry steps (outboard of the catwalk)
    for (xa, xb) in [(CX - PW + 1.5, CX - PW + 9.5), (CX + PW - 9.5, CX + PW - 1.5)]:
        for i in range(4):
            box(f"PoolStep_{xa}_{i}", xa, xb, REC_Y0, REC_Y0 + 1.6 * (4 - i), REC_Z, REC_Z + 3.75 * (i + 1) - 0.01, M_TILE, bevel=0.1)
    for side in (-1, 1):
        x0, x1 = sorted((CX + side * (PW + 0.9), CX + side * (hd(70) + 0.5)))
        box(f"PoolSideDeck_{side}", x0, x1, REC_Y0 - 0.6, REC_Y1 + 0.6, 24.2, 25.0, M_WHITE, top=M_TEAK, bevel=0)
        x0, x1 = sorted((CX + side * (PW + 0.1), CX + side * (PW + 1.6)))
        box(f"PoolCopingS_{side}", x0, x1, REC_Y0 - 1.6, REC_Y1 + 1.6, 25.0, 25.35, M_WHITE, bevel=0.1)
    # catwalk (raised to deck level) on stainless lifting columns
    # water volume
    M_POOLW = bpy.data.materials.new("Pool_Water"); M_POOLW.use_nodes = True; M_POOLW.diffuse_color = (0.6, 0.85, 0.9, 1)
    N, L = M_POOLW.node_tree.nodes, M_POOLW.node_tree.links; b = N["Principled BSDF"]
    b.inputs["Base Color"].default_value = (1, 1, 1, 1); b.inputs["Roughness"].default_value = 0.01
    b.inputs["Transmission Weight"].default_value = 1.0; b.inputs["IOR"].default_value = 1.333
    nzp = N.new("ShaderNodeTexNoise"); nzp.inputs["Scale"].default_value = 0.25; nzp.inputs["Detail"].default_value = 3
    tcp = N.new("ShaderNodeTexCoord"); L.new(tcp.outputs["Object"], nzp.inputs["Vector"])
    bpp = N.new("ShaderNodeBump"); bpp.inputs["Strength"].default_value = 0.15; bpp.inputs["Distance"].default_value = 0.2
    L.new(nzp.outputs["Fac"], bpp.inputs["Height"]); L.new(bpp.outputs[0], b.inputs["Normal"])
    va = N.new("ShaderNodeVolumeAbsorption"); va.inputs["Color"].default_value = (0.55, 0.88, 0.9, 1); va.inputs["Density"].default_value = 0.35
    L.new(va.outputs[0], N["Material Output"].inputs["Volume"])
    box("PoolWater", CX - PW + 0.05, CX + PW - 0.05, REC_Y0 + 0.05, REC_Y1 - 0.05, REC_Z + 0.05, POOL_Z, M_POOLW, bevel=0)
    # underwater lights
    M_PLIGHT = bpy.data.materials.new("Pool_Light"); M_PLIGHT.use_nodes = True
    N = M_PLIGHT.node_tree.nodes; N.remove(N["Principled BSDF"]); em = N.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (0.75, 0.95, 1.0, 1); em.inputs["Strength"].default_value = 6.0
    M_PLIGHT.node_tree.links.new(em.outputs[0], N["Material Output"].inputs["Surface"])
    for side in (-1, 1):
        for yy in (48, 64, 80, 96):
            xw = CX + side * (PW - 0.05)
            cyl(f"PoolLight_{side}_{yy}", (xw, yy, 15), (xw - side * 0.1, yy, 15), 0.9, M_PLIGHT, 20)

    # ---------------- aft deck dining + aft sun pads ----------------
    box("AftTable", CX - 10, CX + 10, 9, 29, 25, 32.5, M_TEAK, bevel=0.2)
    for dx in (-13.5, 13.5):
        for yy in (11, 17, 23):
            box(f"Chair_{dx}_{yy}", CX + dx - 2.5, CX + dx + 2.5, yy, yy + 5, 25, 30, M_WHITE, top=M_CUSH, bevel=0.4)
            bx = CX + dx + (2.0 if dx > 0 else -2.5)
            box(f"ChairBack_{dx}_{yy}", bx, bx + 0.5, yy, yy + 5, 30, 35, M_CUSH, bevel=0.2)
    for (xa, xb) in [(CX - 31, CX - 1), (CX + 1, CX + 31)]:
        box(f"AftSunpad_{xa}", xa, xb, 110, 142, 25, 28.5, M_WHITE, top=M_CUSH, bevel=0.6)

    # ---------------- bow ----------------
    for dx in (-3.5, 3.5):
        cyl(f"Windlass_{dx}", (CX + dx, -190, 25), (CX + dx, -190, 27.5), 1.6, M_STEEL, 20)
    for y in (-180, -60, 30, 140):
        for side in (-1, 1):
            box(f"Cleat_{y}_{side}", CX + side * (hd(y) - 3) - 0.5, CX + side * (hd(y) - 3) + 0.5, y - 1.7, y + 1.7, 25, 25.8, M_STEEL, bevel=0.15)

    # ---------------- railings (main deck) ----------------
    def rp(y, side, dz): return (CX + side * max(0.0, hd(y) - 0.9), y, 25.0 + dz)
    rys = [lerp(-209, 145, i / 200) for i in range(201)]
    tube("Rail_Top", [rp(y, -1, 10) for y in reversed(rys)] + [rp(y, 1, 10) for y in rys[1:]], 0.27, M_STEEL)
    tube("Rail_Mid_S", [rp(y, -1, 5) for y in rys[6:]], 0.14, M_STEEL)
    tube("Rail_Mid_P", [rp(y, 1, 5) for y in rys[6:]], 0.14, M_STEEL)
    for side in (-1, 1):
        y = -204.0
        while y < 146:
            cyl(f"Stanchion_{side}_{y:.0f}", rp(y, side, 0), rp(y, side, 10), 0.2, M_STEEL, 10); y += 15.0
    cyl("BowPost", rp(-209.5, 1, 0), rp(-209.5, 1, 10), 0.25, M_STEEL)

    # ---------------- radar + antennas on the arch ----------------
    ax = (-36 + 4) / 2
    box("RadarPedestal", ax - 1.5, ax + 1.5, 5.8, 8.4, 85.5, 87.5, M_WHITE, bevel=0.3)
    box("RadarArray", ax - 7, ax + 7, 6.6, 7.6, 87.5, 88.6, M_WHITE, bevel=0.3)
    cyl("RadarDomeBase", (ax, 0.0, 75.0), (ax, 0.0, 77.0), 3.6, M_WHITE, 32)
    for dx in (-9, 9):
        cyl(f"Antenna_{dx}", (ax + dx, 7.0, 85.5), (ax + dx, 7.3, 100.0), 0.16, M_WHITE, 8)

    # =========================================================== INTERIORS
    def wood_mat(name, c1, c2, plank=1.8, length=20.0, rough=0.35):
        m = bpy.data.materials.new(name); m.use_nodes = True; m.diffuse_color = (*c1, 1)
        N, L = m.node_tree.nodes, m.node_tree.links; b = N["Principled BSDF"]
        tc = N.new("ShaderNodeTexCoord"); mp = N.new("ShaderNodeMapping"); mp.inputs["Rotation"].default_value = (0, 0, math.radians(90))
        L.new(tc.outputs["Object"], mp.inputs[0])
        br = N.new("ShaderNodeTexBrick"); br.offset = 0.41
        br.inputs["Scale"].default_value = 1.0; br.inputs["Mortar Size"].default_value = 0.02
        br.inputs["Brick Width"].default_value = length; br.inputs["Row Height"].default_value = plank
        br.inputs["Color1"].default_value = (*c1, 1); br.inputs["Color2"].default_value = (*c2, 1)
        br.inputs["Mortar"].default_value = tuple(v * 0.6 for v in c1) + (1,)
        L.new(mp.outputs[0], br.inputs["Vector"])
        nz = N.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 2.0; nz.inputs["Detail"].default_value = 8
        mp2 = N.new("ShaderNodeMapping"); mp2.inputs["Scale"].default_value = (3.0, 0.12, 0.12)
        L.new(tc.outputs["Object"], mp2.inputs[0]); L.new(mp2.outputs[0], nz.inputs["Vector"])
        mc = N.new("ShaderNodeMix"); mc.data_type = 'RGBA'; mc.blend_type = 'MULTIPLY'; mc.inputs["Factor"].default_value = 0.3
        L.new(br.outputs["Color"], mc.inputs[6]); L.new(nz.outputs["Fac"], mc.inputs[7]); L.new(mc.outputs[2], b.inputs["Base Color"])
        b.inputs["Roughness"].default_value = rough; b.inputs["Coat Weight"].default_value = 0.3
        return m
    M_OAK = wood_mat("Oak_Floor", (0.62, 0.47, 0.32), (0.7, 0.55, 0.38))
    M_WALNUT = wood_mat("Walnut", (0.16, 0.09, 0.05), (0.2, 0.12, 0.07), plank=6.0, length=60.0, rough=0.25)
    M_FAB = mat_p("Fabric_Light", (0.66, 0.63, 0.58), rough=0.9, sheen=0.5)
    M_FABN = mat_p("Fabric_Navy", (0.04, 0.07, 0.15), rough=0.9, sheen=0.5)
    M_RUG = mat_p("Rug", (0.5, 0.47, 0.42), rough=1.0, sheen=0.6)
    M_MARBLE = mat_p("Marble", (0.88, 0.87, 0.85), rough=0.08, coat=0.5)
    M_CEIL = mat_p("Ceiling", (0.86, 0.85, 0.83), rough=0.7)
    M_PANEL = mat_p("Wall_Panel", (0.78, 0.74, 0.67), rough=0.6)
    M_CARPET = mat_p("Carpet", (0.55, 0.52, 0.47), rough=1.0, sheen=0.5)
    M_LED = bpy.data.materials.new("LED_Strip"); M_LED.use_nodes = True
    N = M_LED.node_tree.nodes; N.remove(N["Principled BSDF"]); em = N.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (1.0, 0.82, 0.62, 1); em.inputs["Strength"].default_value = 12.0
    M_LED.node_tree.links.new(em.outputs[0], N["Material Output"].inputs["Surface"])
    def X(d): return CX + d
    def ib(name, y0, y1, d0, d1, z0, z1, mat, top=None, bevel=0.15):
        return box(name, X(d0), X(d1), y0, y1, z0, z1, mat, top=top, bevel=bevel)
    def sofa(name, y0, y1, d0, d1, z0, back, fab=None):
        fab = fab or M_FAB
        ib(name + "_base", y0, y1, d0, d1, z0, z0 + 2.4, M_WALNUT, bevel=0.1)
        ib(name + "_seat", y0, y1, d0, d1, z0 + 2.4, z0 + 4.9, fab, bevel=0.5)
        bt = 1.6
        if back == "p": ib(name + "_back", y0, y1, d1 - bt, d1, z0 + 4.9, z0 + 9.5, fab, bevel=0.6)
        if back == "s": ib(name + "_back", y0, y1, d0, d0 + bt, z0 + 4.9, z0 + 9.5, fab, bevel=0.6)
        if back == "f": ib(name + "_back", y0, y0 + bt, d0, d1, z0 + 4.9, z0 + 9.5, fab, bevel=0.6)
        if back == "a": ib(name + "_back", y1 - bt, y1, d0, d1, z0 + 4.9, z0 + 9.5, fab, bevel=0.6)
    def chair(name, yc, dc, z0, back):
        ib(name + "_seat", yc - 2.3, yc + 2.3, dc - 2.3, dc + 2.3, z0 + 4.2, z0 + 5.2, M_FAB, bevel=0.3)
        for (a, b_) in [(-1.9, -1.9), (-1.9, 1.9), (1.9, -1.9), (1.9, 1.9)]:
            cyl(f"{name}_leg{a}{b_}", (X(dc + b_), yc + a, z0), (X(dc + b_), yc + a, z0 + 4.2), 0.2, M_WALNUT, 8)
        if back == "s": ib(name + "_back", yc - 2.3, yc + 2.3, dc - 2.3, dc - 1.8, z0 + 5.2, z0 + 10.5, M_FAB, bevel=0.2)
        else: ib(name + "_back", yc - 2.3, yc + 2.3, dc + 1.8, dc + 2.3, z0 + 5.2, z0 + 10.5, M_FAB, bevel=0.2)
    def area(name, y, d, z, size, power, color=(1.0, 0.86, 0.72)):
        ld_ = bpy.data.lights.new(name, 'AREA'); ld_.energy = power; ld_.size = size; ld_.color = color
        ob = new_obj(name, ld_); ob.location = (X(d), y, z); return ob

    ZM, ZU = 25.4, 50.4                           # main deck floor, upper deck floor
    SPY, SPD, SPR = -69.0, -15.0, 9.0             # spiral stair core (same on every deck)
    # --- floors / ceilings (hole for the stair core) ---
    ib("FloorBridge", -137, -101, -17, 17, 25.0, ZM, M_WHITE, top=M_OAK, bevel=0)
    ib("FloorA", -101, -78.5, -24.6, 24.6, 25.0, ZM, M_WHITE, top=M_OAK, bevel=0)
    ib("FloorB", -78.5, -59.5, -5, 24.6, 25.0, ZM, M_WHITE, top=M_OAK, bevel=0)
    ib("FloorC", -59.5, 0.6, -24.6, 24.6, 25.0, ZM, M_WHITE, top=M_OAK, bevel=0)
    ib("CeilFwd", -101, -79, -24.6, 24.6, 48.3, 49.9, M_CEIL, bevel=0)
    ib("UpperFloorB", -79, -59.5, -5, 24.6, 48.3, ZU, M_CEIL, top=M_OAK, bevel=0)
    ib("UpperFloorC", -59.5, 0.6, -24.6, 24.6, 48.3, ZU, M_CEIL, top=M_OAK, bevel=0)
    ib("SkyCeiling", -79, 18, -24.6, 24.6, 73.0, 74.6, M_CEIL, bevel=0)
    for side in (-1, 1):
        ib(f"SalonLED_{side}", -99, -1, side * 21.5 - 0.3, side * 21.5 + 0.3, 48.0, 48.3, M_LED, bevel=0)
        ib(f"SkyLED_{side}", -77, -2, side * 21.5 - 0.3, side * 21.5 + 0.3, 72.7, 73.0, M_LED, bevel=0)
    # --- bridge ---
    ib("BridgeConsole", -137, -130, -13, 13, ZM, 35.5, M_WALNUT, top=M_DARK, bevel=0.3)
    for d in (-5, 5):
        ib(f"HelmChair_{d}", -126, -121, d - 2.5, d + 2.5, ZM, ZM + 5.5, M_FABN, bevel=0.5)
        ib(f"HelmChairBack_{d}", -121.5, -120, d - 2.5, d + 2.5, ZM + 5.5, ZM + 12, M_FABN, bevel=0.4)
    for i in range(24):                                            # Steuerrad
        a0, a1 = 2 * math.pi * i / 24, 2 * math.pi * (i + 1) / 24
        cyl(f"Wheel_{i}", (X(-4 + 3.6 * math.cos(a0)), -128.4, 36.5 + 3.6 * math.sin(a0)), (X(-4 + 3.6 * math.cos(a1)), -128.4, 36.5 + 3.6 * math.sin(a1)), 0.32, M_WALNUT, 12)
    for a0 in (math.pi / 2, math.pi * 7 / 6, math.pi * 11 / 6):
        cyl(f"WheelSpoke_{a0:.1f}", (X(-4), -128.4, 36.5), (X(-4 + 3.6 * math.cos(a0)), -128.4, 36.5 + 3.6 * math.sin(a0)), 0.22, M_STEEL, 12)
    cyl("WheelHub", (X(-4), -130.2, 36.5), (X(-4), -128.0, 36.5), 0.7, M_STEEL, 20)
    M_SCR = bpy.data.materials.new("Screen"); M_SCR.use_nodes = True
    SN = M_SCR.node_tree.nodes; SN.remove(SN["Principled BSDF"]); se = SN.new("ShaderNodeEmission")
    se.inputs["Color"].default_value = (0.05, 0.22, 0.32, 1); se.inputs["Strength"].default_value = 0.2
    M_SCR.node_tree.links.new(se.outputs[0], SN["Material Output"].inputs["Surface"])
    for d in (-8, 0, 8):
        ib(f"ScreenBody_{d}", -134.6, -133.9, d - 3.6, d + 3.6, 35.5, 39.6, M_DARK, bevel=0.15)
        ib(f"ScreenFace_{d}", -133.9, -133.85, d - 3.3, d + 3.3, 35.9, 39.3, M_SCR, bevel=0)
    # bulkhead bridge / pantry with door
    ib("BulkheadL", -102.4, -101.4, -24.6, -4.5, ZM, 48.3, M_WALNUT, bevel=0.05)
    ib("BulkheadR", -102.4, -101.4, 4.5, 24.6, ZM, 48.3, M_WALNUT, bevel=0.05)
    ib("BulkheadTop", -102.4, -101.4, -4.5, 4.5, 46.0, 48.3, M_WALNUT, bevel=0.05)
    # --- pantry ---
    ib("PantryCounter", -100, -82, 19.5, 24.6, ZM, 34.5, M_WHITE, top=M_MARBLE, bevel=0.15)
    ib("PantryIsland", -96, -86, 6, 14, ZM, 34.8, M_WALNUT, top=M_MARBLE, bevel=0.2)
    # --- dining ---
    ib("DiningTop", -71, -51, 6, 16, 32.6, 33.4, M_WALNUT, bevel=0.3)
    ib("DiningPedestal", -66, -56, 9.5, 12.5, ZM, 32.6, M_WALNUT, bevel=0.2)
    for yc in (-67.5, -61, -54.5):
        chair(f"ChairS_{yc}", yc, 3.0, ZM, "s")
        chair(f"ChairP_{yc}", yc, 19.0, ZM, "p")
    # --- salon ---
    sofa("SalonSofaP", -38, -8, 17.5, 24.2, ZM, "p")
    sofa("SalonSofaS", -36, -10, -24.2, -17.5, ZM, "s")
    for i, yy in enumerate((-33, -26, -19, -12)):
        ib(f"CushionP_{i}", yy, yy + 4, 21.0, 22.6, ZM + 4.9, ZM + 8.6, M_FABN if i % 2 else M_FAB, bevel=0.6)
    ib("SalonRug", -40, -5, -15, 15, ZM, ZM + 0.12, M_RUG, bevel=0)
    ib("CoffeeTable", -28, -17, -5.5, 5.5, ZM + 0.12, ZM + 4.2, M_WALNUT, top=M_MARBLE, bevel=0.3)
    ib("Sideboard", -44.5, -41.5, -12, 12, ZM, ZM + 8.5, M_WALNUT, bevel=0.15)
    ib("Vase", -43.6, -42.4, 7, 8.2, ZM + 8.5, ZM + 12.5, M_WHITE, bevel=0.5)
    # --- spiral stair (lower deck -> main deck -> upper deck), identical core position ---
    z_lo, z_hi = -10.6, ZU
    nsteps = 34; rise = (z_hi - z_lo) / nsteps; dang = math.radians(26)
    cxs, cys = X(SPD), SPY
    cyl("SpiralPole", (cxs, cys, ZM - 0.4), (cxs, cys, z_hi + 9), 0.7, M_STEEL, 20)
    rail = []
    for i in range(nsteps):
        a0 = i * dang; a1 = a0 + dang * 1.05; zt = z_lo + (i + 1) * rise
        if zt < ZM + 0.5: continue
        pts = [(cxs, cys)] + [(cxs + SPR * math.cos(a0 + (a1 - a0) * k / 4), cys + SPR * math.sin(a0 + (a1 - a0) * k / 4)) for k in range(5)]
        v = [(x, y, zt - 0.45) for x, y in pts] + [(x, y, zt) for x, y in pts]
        n = len(pts)
        f = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(k, (k + 1) % n, (k + 1) % n + n, k + n) for k in range(n)]
        st = mesh_from(f"SpiralStep_{i}", v, f, [M_OAK])
        am = (a0 + a1) / 2
        px, py = cxs + (SPR - 0.4) * math.cos(am), cys + (SPR - 0.4) * math.sin(am)
        cyl(f"SpiralBaluster_{i}", (px, py, zt), (px, py, zt + 9.5), 0.12, M_STEEL, 8)
        rail.append((px, py, zt + 9.5))
    tube("SpiralRail", rail, 0.3, M_STEEL)
    # --- sky lounge ---
    sofa("SkySofaP", -60, -30, 17.5, 24.2, ZU, "p")
    sofa("SkySofaPF", -60, -53.5, 8.5, 17.5, ZU, "f")
    sofa("SkySofaS", -52, -26, -24.2, -17.5, ZU, "s")
    ib("SkyRug", -58, -27, -14, 15, ZU, ZU + 0.12, M_RUG, bevel=0)
    ib("SkyTable", -50, -38, -2, 8, ZU + 0.12, ZU + 4.0, M_WALNUT, top=M_MARBLE, bevel=0.3)
    ib("SkyBar", -22, -6, 18.5, 24.2, ZU, ZU + 10.6, M_WALNUT, top=M_MARBLE, bevel=0.2)
    for yy in (-19, -14, -9):
        cyl(f"Stool_{yy}", (X(15.5), yy, ZU), (X(15.5), yy, ZU + 7.6), 0.35, M_STEEL, 12)
        cyl(f"StoolSeat_{yy}", (X(15.5), yy, ZU + 7.6), (X(15.5), yy, ZU + 8.3), 1.7, M_FABN, 24)
    ib("SkySideboard", -22, -6, -24.2, -19.5, ZU, ZU + 5.0, M_WALNUT, bevel=0.15)
    for i, yy in enumerate((-56, -48, -40, -33)):
        ib(f"SkyCushion_{i}", yy, yy + 4, 21.0, 22.6, ZU + 4.9, ZU + 8.6, M_FABN if i % 2 == 0 else M_FAB, bevel=0.6)
    # --- master stateroom (lower deck, inside the hull) ---
    ZL = -10.0 if VAR == "A" else -5.0; ZS = ZL + 2.0; INS = 0.9
    MY0, MY1 = -26.0, 16.0
    yl = [lerp(MY0, MY1, i / 24) for i in range(25)]
    fv, ff = [], []
    for y in yl:
        w = x_at_z(y, ZS) - INS
        fv += [(X(-w), y, ZL), (X(w), y, ZL)]
    for i in range(len(yl) - 1):
        a = 2 * i; ff.append((a, a + 1, a + 3, a + 2))
    mesh_from("MasterFloor", fv, ff, [M_CARPET])
    ib("MasterCeiling", MY0, MY1, -(x_at_z(0, 22.0) - 0.9), x_at_z(0, 22.0) - 0.9, 22.0, 22.6, M_CEIL, bevel=0)
    for side in (-1, 1):
        ib(f"MasterLED_{side}", MY0 + 2, MY1 - 2, side * 26 - 0.3, side * 26 + 0.3, 21.7, 22.0, M_LED, bevel=0)
    M_LINE = mat_p("Cabin_Lining", (0.8, 0.76, 0.69), rough=0.6)
    N, L = M_LINE.node_tree.nodes, M_LINE.node_tree.links
    sp = obj_xyz(N, L)
    wmask = m_op(N, L, 'MULTIPLY', band(N, L, sp.outputs["Z"], 5.0, 9.5, 0.12), band(N, L, sp.outputs["Y"], -14, 24, 0.3))
    mx = N.new("ShaderNodeMixShader"); L.new(wmask, mx.inputs[0]); L.new(N["Principled BSDF"].outputs[0], mx.inputs[1])
    L.new(glass_node(N, (0.9, 0.95, 0.97)).outputs[0], mx.inputs[2]); L.new(mx.outputs[0], N["Material Output"].inputs["Surface"])
    zl = [ZS + i * (22.0 - ZS) / 32 for i in range(33)]
    for side in (-1, 1):
        sv = [(X(side * (x_at_z(y, ZS) - INS)), y, z) for y in yl for z in (ZL, ZS)]
        mesh_from(f"MasterSkirting_{side}", sv, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(yl) - 1)], [M_LINE])
        lv_ = [(X(side * (x_at_z(y, ZS) - dx)), y, ZS) for y in yl for dx in (INS, 0.9)]
        mesh_from(f"MasterLedge_{side}", lv_, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(yl) - 1)], [M_WALNUT])
    for side in (-1, 1):
        lv, lf = [], []
        for y in yl:
            for z in zl:
                lv.append((X(side * (x_at_z(y, z) - 0.9)), y, z))
        nz_ = len(zl)
        for i in range(len(yl) - 1):
            for k in range(nz_ - 1):
                a = i * nz_ + k; lf.append((a, a + 1, a + nz_ + 1, a + nz_))
        lo = mesh_from(f"MasterLining_{side}", lv, lf, [M_LINE], smooth=True)
    for (bn, by, bm_) in (("MasterBulkheadF", MY0 - 0.3, M_WALNUT), ("MasterBulkheadA", MY1 + 0.3, M_PANEL)):
        bz = [ZL] + zl; bv_ = [(X(-(x_at_z(by, max(z, ZS)) - 0.8)), by, z) for z in bz] + [(X(x_at_z(by, max(z, ZS)) - 0.8), by, z) for z in reversed(bz)]
        mesh_from(bn, bv_, [tuple(range(len(bv_)))], [bm_])
    ib("Headboard", MY0, MY0 + 1.6, -13, 13, ZL, ZL + 13, M_FAB, bevel=0.5)
    ib("BedBase", -24.4, -2, -10, 10, ZL, ZL + 4, M_WALNUT, bevel=0.3)
    ib("Mattress", -24.2, -2.4, -9.6, 9.6, ZL + 4, ZL + 6.4, M_WHITE, bevel=0.6)
    ib("Duvet", -16, -2.0, -9.9, 9.9, ZL + 6.4, ZL + 7.0, M_FAB, bevel=0.4)
    ib("Throw", -8, -4.5, -10.0, 10.0, ZL + 7.0, ZL + 7.3, M_FABN, bevel=0.2)
    for d in (-5, 5):
        ib(f"Pillow_{d}", -23.8, -20.3, d - 3.8, d + 3.8, ZL + 6.4, ZL + 8.4, M_WHITE, bevel=0.7)
    for side in (-1, 1):
        ib(f"Nightstand_{side}", -24.5, -20.5, side * 12.5 - 2.2, side * 12.5 + 2.2, ZL, ZL + 5.5, M_WALNUT, top=M_MARBLE, bevel=0.2)
        cyl(f"Lamp_{side}", (X(side * 12.5), -22.5, ZL + 5.5), (X(side * 12.5), -22.5, ZL + 9), 0.9, M_LED, 16)
    sofa("MasterSofa", 3, 13, 12.5, 18.8, ZL, "p")
    ib("Vanity", 4, 11, -18.8, -14.5, ZL, ZL + 8, M_WALNUT, top=M_MARBLE, bevel=0.2)
    ib("MasterRug", -3, 14, -8, 8, ZL, ZL + 0.12, M_RUG, bevel=0)

    # interior lights
    for y in (-88, -62, -36, -14):
        area(f"SalonLight_{y}", y, 0, 48.0, 10, 140)
    for y in (-62, -40, -18):
        area(f"SkyLight_{y}", y, 0, 72.7, 10, 120)
    for y in (-16, 4):
        area(f"MasterLight_{y}", y, 0, 21.7, 9, 110)

# ================================================================ PLAN (SVG)
def write_plan(path, profile_png=None):
    P = 1190.0 / 417.0
    W, H = 1400, 1960
    def sx(y): return 1290 - (y - Y_TIP) * P
    out = []; A = out.append
    def poly(pts, **kw):
        attrs = " ".join(f'{k.replace("_", "-")}="{v}"' for k, v in kw.items())
        return f'<polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in pts)}" {attrs}/>'
    def text(x, y, s, size=12, anchor="middle", weight="400", fill="#1f2937"):
        return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" text-anchor="{anchor}" font-weight="{weight}" fill="{fill}">{s}</text>'
    def m(v): return f"{v * S:.1f}".replace(".", ",")
    A(f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Helvetica, Arial, sans-serif">')
    A('<defs><pattern id="teak" width="8" height="4" patternUnits="userSpaceOnUse"><rect width="8" height="4" fill="#ead9c0"/><line x1="0" y1="3.7" x2="8" y2="3.7" stroke="#d2b893" stroke-width="0.6"/></pattern></defs>')
    A(f'<rect width="{W}" height="{H}" fill="#fbfaf7"/>')
    A('<text x="60" y="62" font-size="30" font-weight="700" fill="#14233a">Motoryacht „Tinker“ – Generalplan</text>')
    A(f'<text x="60" y="92" font-size="15" fill="#4a5568">Länge über alles {m(Y_PLAT - Y_TIP)} m · Breite {m(2 * hd(0))} m · Tiefgang ca. {"1,7" if VAR == "A" else "2,4"} m · Variante {VAR} · Deckshöhe {m(25)} m · 4 Gästekabinen (8 Gäste) + 4 Crew</text>')

    # ---- profile ----
    zmax, zmin = 103.0, -30.0
    top_y = 130
    def pz(z): return top_y + (zmax - z) * P
    A(text(60, 122, "SEITENANSICHT (Steuerbord)", 16, "start", "700", "#14233a"))
    A(f'<line x1="70" y1="{pz(0):.1f}" x2="{W-60}" y2="{pz(0):.1f}" stroke="#7fa7c9" stroke-width="1.3" stroke-dasharray="8 5"/>')
    if profile_png and os.path.exists(profile_png):
        b64 = base64.b64encode(open(profile_png, "rb").read()).decode()
        A(f'<image x="{sx(197):.1f}" y="{pz(zmax):.1f}" width="{417*P:.1f}" height="{(zmax-zmin)*P:.1f}" xlink:href="data:image/png;base64,{b64}" href="data:image/png;base64,{b64}"/>')
    # glazing overlays (same bands as the render materials)
    A(poly([(sx(-97), pz(29)), (sx(-97), pz(46.5)), (sx(0), pz(46.5)), (sx(0), pz(29))], fill="#26303c", opacity="0.88"))
    A(poly([(sx(-78), pz(53.5)), (sx(-78), pz(72)), (sx(18.0), pz(72)), (sx(3.6), pz(53.5))], fill="#26303c", opacity="0.88"))
    for (a, b_) in HULL_WINDOWS:
        A(f'<rect x="{sx(b_):.1f}" y="{pz(9.5):.1f}" width="{(b_-a)*P:.1f}" height="{4.5*P:.1f}" rx="3" fill="#3b4a5e"/>')
    A(text(W - 62, pz(0) - 6, "Wasserlinie", 11, "end", fill="#4f7aa3"))
    for z, lab in [(75, "Dach / Bügel"), (50, "Oberdeck"), (25, "Hauptdeck"), (Z_LD, "Unterdeck")]:
        A(f'<line x1="70" y1="{pz(z):.1f}" x2="96" y2="{pz(z):.1f}" stroke="#c05621" stroke-width="2"/>')
        A(text(100, pz(z) + 4, lab, 11, "start", "600", "#c05621"))
    yd = pz(-30) + 14
    A(f'<line x1="{sx(Y_PLAT):.1f}" y1="{yd:.1f}" x2="{sx(Y_TIP):.1f}" y2="{yd:.1f}" stroke="#4a5568"/>')
    for yy in (Y_PLAT, Y_TIP): A(f'<line x1="{sx(yy):.1f}" y1="{yd-6:.1f}" x2="{sx(yy):.1f}" y2="{yd+6:.1f}" stroke="#4a5568"/>')
    A(text((sx(Y_PLAT) + sx(Y_TIP)) / 2, yd + 17, f"{m(Y_PLAT - Y_TIP)} m", 12, fill="#4a5568"))

    # ---- plan helpers ----
    def hull_pts(z=None, y0=Y_TIP, y1=Y_TRANS, n=140):
        yy = [lerp(y0, y1, i / n) for i in range(n + 1)]
        f = hd if z is None else (lambda y: x_at_z(y, z))
        return [(y, f(y)) for y in yy] + [(y, -f(y)) for y in reversed(yy)]
    def house_pts():
        pts = [(y, d1) for (y, d0, d1) in HOUSE] + [(y, d0) for (y, d0, d1) in reversed(HOUSE)]
        return pts
    def upper_pts():
        return [(UPPER_Y0, -19.0), (UPPER_Y0, 19.0), (-99, 25), (UPPER_Y1, 25), (UPPER_Y1, -25), (-99, -25)]
    SOFA = "#d6dde6"; TEAKF = "#c9a77c"; ROOM = "#ffffff"; TECH = "#e9ebee"; WET = "#eef5fa"; CREW = "#f3f1ec"

    def plan(cy, title, rooms, furn, kind):
        def Pp(y, dx): return (sx(y), cy - dx * P)
        A(text(60, cy - 35 * P - 30, title, 16, "start", "700", "#14233a"))
        cid = "c" + str(cy)
        hp = [Pp(y, d) for (y, d) in hull_pts()]
        if kind == "main":
            A(f'<rect x="{sx(Y_PLAT):.1f}" y="{cy-(hd(170)-1.5)*P:.1f}" width="{(Y_PLAT-172)*P:.1f}" height="{2*(hd(170)-1.5)*P:.1f}" fill="url(#teak)" stroke="#14233a" stroke-width="1.3"/>')
            A(poly(hp, fill="url(#teak)", stroke="#14233a", stroke_width=2.5))
            A(f'<clipPath id="{cid}">{poly(hp)}</clipPath>')
            ho = [Pp(y, d) for (y, d) in house_pts()]
            A(poly(ho, fill="#ffffff", stroke="#14233a", stroke_width=3))
            A(f'<clipPath id="{cid}h">{poly(ho)}</clipPath>')
        elif kind == "upper":
            A(poly(hp, fill="none", stroke="#c3cad3", stroke_width=1, stroke_dasharray="5 4"))
            up = [Pp(y, d) for (y, d) in upper_pts()]
            A(f'<clipPath id="{cid}">{poly(up)}</clipPath>')
            A(f'<clipPath id="{cid}h">{poly(up)}</clipPath>')
            A(poly(up, fill="#ffffff", stroke="#14233a", stroke_width=3))
        else:
            lp = [Pp(y, d) for (y, d) in hull_pts(-4.0, -200, Y_TRANS - 30)]
            A(poly(hp, fill="none", stroke="#c3cad3", stroke_width=1, stroke_dasharray="5 4"))
            A(poly(lp, fill="#ffffff", stroke="#14233a", stroke_width=2.5))
            A(f'<clipPath id="{cid}">{poly(lp)}</clipPath>')
        for r in rooms:
            y0, y1, d0, d1, name = r[:5]; fill = r[5] if len(r) > 5 else ROOM
            clip = cid + "h" if (len(r) > 6 and r[6] == "h") else cid
            xa, ya = Pp(y1, d1)
            A(f'<g clip-path="url(#{clip})"><rect x="{xa:.1f}" y="{ya:.1f}" width="{(y1-y0)*P:.1f}" height="{(d1-d0)*P:.1f}" fill="{fill}" stroke="#14233a" stroke-width="1.3"/></g>')
        A(f'<g clip-path="url(#{cid})">')
        for f in furn:
            if not getattr(f, "label", False): A(f(Pp))
        A('</g>')
        for f in furn:
            if getattr(f, "label", False): A(f(Pp))
        for r in rooms:
            y0, y1, d0, d1, name = r[:5]
            if not name: continue
            lp_ = r[7] if len(r) > 7 else ((y0 + y1) / 2, (d0 + d1) / 2)
            lx, ly = Pp(*lp_)
            for i, ln in enumerate(name.split("|")):
                A(text(lx, ly + 4 + (i - (len(name.split('|')) - 1) / 2) * 13, ln, 11, weight="600", fill="#14233a"))
        A(text(sx(Y_TIP) + 34, cy + 4, "Bug ▶", 12, "start", "600", "#4a5568"))
        A(text(sx(-40), cy - 35 * P - 8, "Backbord", 10, fill="#6b7280"))
        A(text(sx(-40), cy + 35 * P + 17, "Steuerbord", 10, fill="#6b7280"))

    # primitives (y, dx in mm)
    def R(y0, y1, d0, d1, fill="#e5e7eb", stroke="#5b6470", rx=2, dash=None):
        def f(Pp):
            xa, ya = Pp(y1, d1); ds = f' stroke-dasharray="{dash}"' if dash else ""
            return f'<rect x="{xa:.1f}" y="{ya:.1f}" width="{(y1-y0)*P:.1f}" height="{(d1-d0)*P:.1f}" rx="{rx}" fill="{fill}" stroke="{stroke}"{ds}/>'
        return f
    def bed(y0, y1, d0, d1, head="fwd"):
        def f(Pp):
            s = R(y0, y1, d0, d1, "#eef1f5", rx=3)(Pp)
            hy0 = y0 + 0.8 if head == "fwd" else y1 - 4.8
            n = 2 if (d1 - d0) > 14 else 1
            w = (d1 - d0 - 2) / n
            for i in range(n): s += R(hy0, hy0 + 4, d0 + 1 + i * w + 0.4, d0 + 1 + (i + 1) * w - 0.4, "#ffffff", "#8a94a0", 2)(Pp)
            return s
        return f
    def E(y, d, ry, rd, fill=TEAKF):
        def f(Pp):
            cx_, cy_ = Pp(y, d)
            return f'<ellipse cx="{cx_:.1f}" cy="{cy_:.1f}" rx="{ry*P:.1f}" ry="{rd*P:.1f}" fill="{fill}" stroke="#5b6470"/>'
        return f
    def wc(y, d): return E(y, d, 2.4, 1.9, "#ffffff")
    def shower(y0, y1, d0, d1):
        def f(Pp):
            xa, ya = Pp(y1, d1); xb, yb = Pp(y0, d0)
            return (R(y0, y1, d0, d1, "#e6f0f7", rx=0)(Pp) +
                    f'<line x1="{xa:.1f}" y1="{ya:.1f}" x2="{xb:.1f}" y2="{yb:.1f}" stroke="#9fb3c8"/><line x1="{xb:.1f}" y1="{ya:.1f}" x2="{xa:.1f}" y2="{yb:.1f}" stroke="#9fb3c8"/>')
        return f
    def stairs(y0, y1, d0, d1, n=6, up="aft"):
        def f(Pp):
            s = R(y0, y1, d0, d1, "#ffffff", rx=0)(Pp)
            for i in range(1, n):
                yy = y0 + (y1 - y0) * i / n; a = Pp(yy, d0); b = Pp(yy, d1)
                s += f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="#8a94a0"/>'
            m1 = Pp(y1 - 1, (d0 + d1) / 2) if up == "fwd" else Pp(y0 + 1, (d0 + d1) / 2)
            m2 = Pp(y0 + 1.5, (d0 + d1) / 2) if up == "fwd" else Pp(y1 - 1.5, (d0 + d1) / 2)
            s += f'<line x1="{m1[0]:.1f}" y1="{m1[1]:.1f}" x2="{m2[0]:.1f}" y2="{m2[1]:.1f}" stroke="#c05621" stroke-width="1.5"/><circle cx="{m2[0]:.1f}" cy="{m2[1]:.1f}" r="3" fill="#c05621"/>'
            return s
        return f
    def spiral(y, d, r, up=True):
        def f(Pp):
            cx_, cy_ = Pp(y, d); rr = r * P
            s_ = f'<circle cx="{cx_:.1f}" cy="{cy_:.1f}" r="{rr:.1f}" fill="#ffffff" stroke="#5b6470" stroke-width="1.2"/>'
            for k in range(14):
                a = 2 * math.pi * k / 14
                s_ += f'<line x1="{cx_ + 0.12*rr*math.cos(a):.1f}" y1="{cy_ + 0.12*rr*math.sin(a):.1f}" x2="{cx_ + rr*math.cos(a):.1f}" y2="{cy_ + rr*math.sin(a):.1f}" stroke="#8a94a0" stroke-width="0.9"/>'
            s_ += f'<circle cx="{cx_:.1f}" cy="{cy_:.1f}" r="{0.12*rr:.1f}" fill="#8a94a0"/>'
            if up:
                ar = 0.66 * rr; a0, a1 = math.radians(200), math.radians(470)
                pts = " ".join(f"{cx_ + ar*math.cos(a0 + (a1-a0)*i/24):.1f},{cy_ + ar*math.sin(a0 + (a1-a0)*i/24):.1f}" for i in range(25))
                ex, ey = cx_ + ar*math.cos(a1), cy_ + ar*math.sin(a1)
                s_ += f'<polyline points="{pts}" fill="none" stroke="#c05621" stroke-width="1.5"/><circle cx="{ex:.1f}" cy="{ey:.1f}" r="3" fill="#c05621"/>'
            return s_
        return f
    def helm(y, d):
        def f(Pp):
            cx_, cy_ = Pp(y, d)
            return f'<circle cx="{cx_:.1f}" cy="{cy_:.1f}" r="{2.6*P:.1f}" fill="none" stroke="#14233a" stroke-width="2.5"/><circle cx="{cx_:.1f}" cy="{cy_:.1f}" r="2.5" fill="#14233a"/>'
        return f
    def lab(y, d, s, size=9, fill="#6b7280", weight="400", rot=False):
        def f(Pp):
            x_, y_ = Pp(y, d)
            if rot:
                return (f'<text x="{x_:.1f}" y="{y_:.1f}" font-size="{size}" text-anchor="middle" font-weight="{weight}" fill="{fill}" '
                        f'transform="rotate(-90 {x_:.1f} {y_:.1f})" dy="4">{s}</text>')
            return text(x_, y_, s, size, weight=weight, fill=fill)
        f.label = True
        return f

    def unclipped(f): f.label = True; return f
    # ===== OBERDECK (z 50) =====
    up_rooms = [
        (UPPER_Y0, TERR_Y1, -25, 25, "", "url(#teak)", "h"),
        (TERR_Y1, UPPER_Y1, -25, 25, "", ROOM, "h"),
    ]
    up_furn = [
        R(-117, -112, -14, 14, SOFA), R(-112, -96, -21, -16, SOFA), R(-112, -96, 16, 21, SOFA), E(-104, 0, 7, 4.5),
        lab(-103, -10.5, "Vordeck-Lounge", 10, "#14233a", "600"), lab(-91.5, 9, "Schanzkleid 0,9 m", 8),
        R(-80, -78.5, -24, 24, "#7fa7c9", "#4f7aa3", 0),
        R(-60, -30, 17.5, 24.2, SOFA), R(-60, -53.5, 8.5, 17.5, SOFA), R(-52, -26, -24.2, -17.5, SOFA),
        R(-50, -38, -2, 8, TEAKF), R(-58, -27, -14, 15, "none", "#b8bec6", 3, "3 3"),
        lab(-38, -10, "Skylounge", 11, "#14233a", "600"),
        R(-22, -6, 18.5, 24.2, "#f4f4f2"), E(-19, 15.5, 1.7, 1.7, SOFA), E(-14, 15.5, 1.7, 1.7, SOFA), E(-9, 15.5, 1.7, 1.7, SOFA),
        lab(-14, 10, "Bar", 9), R(-22, -6, -24.2, -19.5, "#e5e7eb"), lab(-14, -15.5, "TV / Kino", 9),
        spiral(-69, -15, 9, up=False), lab(-69, -2.5, "Wendeltreppe", 8.5, "#c05621"),
        R(0, 1.5, -24, 24, "#7fa7c9", "#4f7aa3", 0), lab(-3, 0, "Glasfront", 8),
        unclipped(R(UPPER_Y1, ROOF_AFT, -25, 25, "none", "#c05621", 0, "6 4")), lab(11, 0, "Dachüberstand", 9, "#c05621", rot=True),
    ]
    plan(760, "OBERDECK", up_rooms, up_furn, "upper")

    # ===== HAUPTDECK (z 25) =====
    md_rooms = [
        (-139, -102, -25, 25, "Brücke", ROOM, "h", (-114.5, 13.5)),
        (-102, -79, -25, 25, "Pantry", ROOM, "h", (-89, 2)),
        (-79, -44, -25, 25, "Ess-|bereich", ROOM, "h", (-52, -14)),
        (-44, 1, -25, 25, "Salon", ROOM, "h", (-6, -2)),
    ]
    md_furn = [
        R(-136, -128, -12, 10, "#f4f4f2"), helm(-125, -4), R(-124, -119, -9, -3, SOFA), R(-124, -119, 2, 8, SOFA),
        R(-110, -104, -18, 18, SOFA), R(-110, -104, 18, 22, SOFA),
        R(-100, -82, 19.5, 24.6, "#f4f4f2"), R(-96, -86, 6, 14, "#f4f4f2"),
        R(-102.4, -101.4, -25, -4.5, "#14233a", "#14233a", 0), R(-102.4, -101.4, 4.5, 25, "#14233a", "#14233a", 0),
        spiral(-69, -15, 9), lab(-69, -3.5, "Wendeltreppe", 8, "#c05621"),
        R(-71, -51, 6, 16, TEAKF), *[R(yc - 2.3, yc + 2.3, dd - 2.3, dd + 2.3, SOFA) for yc in (-67.5, -61, -54.5) for dd in (3, 19)],
        R(-38, -8, 17.5, 24.2, SOFA), R(-36, -10, -24.2, -17.5, SOFA), R(-40, -5, -15, 15, "none", "#b8bec6", 3, "3 3"),
        R(-28, -17, -5.5, 5.5, TEAKF), R(-44.5, -41.5, -12, 12, "#e5e7eb"),
        R(0, 1.5, -24, 24, "#7fa7c9", "#4f7aa3", 0), lab(4, 0, "Glasschiebetüren", 8, rot=True),
        R(-164, -139, -12.5, 12.5, "#ece4d6"), lab(-151.5, 0, "Sonnenpolster", 9.5, "#14233a", "600"),
        E(-190, -3.5, 1.6, 1.6, "#b7bec7"), E(-190, 3.5, 1.6, 1.6, "#b7bec7"), lab(-196, 0, "Anker", 8.5),
        R(9, 29, -10, 10, TEAKF), *[R(yy, yy + 5, dd - 2.5, dd + 2.5, SOFA) for yy in (11, 17, 23) for dd in (-13.5, 13.5)],
        lab(19, -24, "Achterdeck", 10, "#14233a", "600"),
        R(REC_Y0, REC_Y1, -PW, PW, "#9fd3db", "#14233a", 0),
        *[E(yy, sd * (PW - 0.05), 1.0, 0.7, "#fff7c2") for yy in (48, 64, 80, 96) for sd in (-1, 1)],
        stairs(REC_Y0, REC_Y0 + 6.4, -PW + 1.5, -PW + 9.5, 4, "fwd"), stairs(REC_Y0, REC_Y0 + 6.4, PW - 9.5, PW - 1.5, 4, "fwd"),
        lab(71, 0, f"Pool {'4,0' if VAR == 'A' else '6,0'} m breit", 10, "#14233a", "600"), lab(71, -5.5, "Tiefe ca. 1,2 m", 8.5, "#2c5d73"),
        R(110, 142, -31, -1, "#ece4d6"), R(110, 142, 1, 31, "#ece4d6"), lab(126, 0, "Sonnenliegen", 10, "#14233a", "600"),
        stairs(146, 176, -15, 15, 8, "fwd"),
        lab(184, 0, "Badeplattform", 10, "#14233a", "600", rot=True),
        lab(-60, 30, "Seitendeck", 8.5), lab(-60, -30, "Seitendeck", 8.5),
    ]
    plan(1200, "HAUPTDECK", md_rooms, md_furn, "main")

    # ===== UNTERDECK (floor z = -11) =====
    ld = [
        (-200, -176, -35, 35, "Kettenkasten", "#e9ebee", "", (-186, 0)),
        (-176, -148, 0, 35, "Crew 1", CREW), (-176, -148, -35, 0, "Crew 2", CREW),
        (-148, -122, -35, 35, "Crew-Messe", CREW, "", (-135, -15)),
        (-122, -98, -35, 35, "Kombüse", "#ffffff"),
        (-98, -79, -35, 35, "VIP-Kabine", ROOM, "", (-90, -17)),
        (-79, -58, -35, 5, "", "#f6f6f4"),
        (-79, -58, 5, 35, "VIP-Bad", WET, "", (-67, 19)),
        (-58, -36, 5, 35, "", ROOM),
        (-58, -36, -35, -5, "", ROOM),
        (-58, -26, -5, 5, "", "#f6f6f4"),
        (-36, -26, 5, 35, "Bad", WET, "", (-31, 18)), (-36, -26, -35, -5, "Bad", WET, "", (-31, -18)),
        (-26, 16, -35, 35, "Eigner-|kabine", ROOM, "", (8.5, -2)),
        (16, 30, -35, 35, "", ROOM),
        (30, 102, -35, 35, "Maschinenraum", TECH, "", (66, 0)),
        (102, 146, -35, 35, "Tender-Garage|und Technik", TECH, "", (124, 24)),
    ]
    ld_furn = [
        bed(-166, -154, 8, 22), bed(-166, -154, -22, -8),
        R(-144, -134, -10, 10, TEAKF, rx=3), R(-128, -124, -20, 20, "#e5e7eb"),
        R(-120, -116, -24, 24, "#f4f4f2"), R(-108, -102, -10, 10, "#f4f4f2"),
        bed(-96, -82, 2, 20), R(-96, -91, -16, -8, "#e5e7eb"), shower(-78, -71, 6, 13), wc(-61.5, 9), lab(-69, 0, "Lobby", 9, "#14233a", "600", rot=True),
        lab(-39, 17, "Gäste BB", 9.5, "#14233a", "600", rot=True), lab(-39, -17, "Gäste StB", 9.5, "#14233a", "600", rot=True),
        bed(-56, -42, 12, 26), bed(-56, -42, -26, -12),
        shower(-35, -27, 22, 29), wc(-31, 12), shower(-35, -27, -29, -22), wc(-31, -12),
        spiral(-69, -15, 9), lab(-50, 0, "Flur", 8.5, rot=True),
        bed(-24.4, -2, -10, 10), R(-24.5, -20.5, 10.3, 14.7, TEAKF), R(-24.5, -20.5, -14.7, -10.3, TEAKF),
        R(3, 13, 12.5, 18.8, SOFA), R(4, 11, -18.8, -14.5, "#e5e7eb"),
        R(16, 29, 2, 30, WET, rx=0), shower(17, 24, 23, 30), wc(26, 18),
        R(16, 29, -30, -2, "#f6f6f4", rx=0), lab(22.5, -16, "Ankleide", 8.5),
        lab(20.5, 9, "Bad Eigner", 8),
        R(45, 85, -22, -8, "#b7bec7"), R(45, 85, 8, 22, "#b7bec7"),
        lab(65, -15, "Motor StB", 8.5, "#374151"), lab(65, 15, "Motor BB", 8.5, "#374151"),
        R(90, 98, -6, 6, "#d1d5db"), lab(94, 0, "Gen.", 8, "#374151"),
        R(108, 140, -14, 14, "#dde3ea", "#5b6470", 8), lab(124, 0, "Tender 4 m", 8.5, "#374151"),
    ]
    plan(1640, "UNTERDECK (Boden ca. 1 m unter Wasserlinie)", ld, ld_furn, "lower")

    ly = H - 40
    sb = (1.0 / S) * P
    for i in range(5): A(f'<rect x="{60+i*sb:.1f}" y="{ly-8}" width="{sb:.1f}" height="8" fill="{"#14233a" if i % 2 == 0 else "#fbfaf7"}" stroke="#14233a"/>')
    A(text(60, ly + 14, "0", 11)); A(text(60 + 5 * sb, ly + 14, "5 m", 11))
    A(text(W - 60, ly + 10, "Teak = Außendeck · gestrichelt = Rumpf auf Hauptdeckhöhe · roter Pfeil = Treppe aufwärts · Wendeltreppe verbindet alle drei Decks", 11, "end", fill="#6b7280"))
    A('</svg>')
    open(path, "w", encoding="utf-8").write("\n".join(out))

if MODE == "plan":
    write_plan(OUT + "/Raumplan_Decks.svg", OUT + "/profile_ortho.png")
    log("plan only"); LOG.close(); raise SystemExit

# ================================================================ environment
bpy.ops.mesh.primitive_plane_add(size=2, location=(0, 0, 0))
ocean = bpy.context.active_object; ocean.name = "Ocean"
om = ocean.modifiers.new("Ocean", 'OCEAN')
om.geometry_mode = 'GENERATE'; om.spatial_size = 50; om.resolution = 14 if MODE == 'final' else 8
om.repeat_x = om.repeat_y = 14
om.wave_scale = 0.5; om.choppiness = 1.3; om.wind_velocity = 9.0; om.wave_alignment = 0.4; om.wave_direction = math.radians(30)
om.use_normals = True; om.random_seed = 7
ocean.location = (-om.spatial_size * om.repeat_x / 2, -om.spatial_size * om.repeat_y / 2, 0)
for p in ocean.data.polygons: p.use_smooth = True
def make_water(name, foam=True):
    m = bpy.data.materials.new(name); m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links; b = N["Principled BSDF"]
    b.inputs["Roughness"].default_value = 0.05 if foam else 0.16; b.inputs["IOR"].default_value = 1.333
    lw = N.new("ShaderNodeLayerWeight"); lw.inputs["Blend"].default_value = 0.3
    cr = N.new("ShaderNodeMix"); cr.data_type = 'RGBA'
    cr.inputs[6].default_value = (0.01, 0.06, 0.07, 1); cr.inputs[7].default_value = (0.004, 0.02, 0.03, 1)
    L.new(lw.outputs["Facing"], cr.inputs["Factor"]); L.new(cr.outputs[2], b.inputs["Base Color"])
    tcw = N.new("ShaderNodeTexCoord")
    rip = N.new("ShaderNodeTexNoise"); rip.inputs["Scale"].default_value = 1.8; rip.inputs["Detail"].default_value = 6
    L.new(tcw.outputs["Object"], rip.inputs["Vector"])
    rb = N.new("ShaderNodeBump"); rb.inputs["Strength"].default_value = 0.12 if foam else 0.35; rb.inputs["Distance"].default_value = 0.05
    L.new(rip.outputs["Fac"], rb.inputs["Height"]); L.new(rb.outputs[0], b.inputs["Normal"])
    if foam:
        at = N.new("ShaderNodeAttribute"); at.attribute_name = "hull_dist"; at.attribute_type = 'GEOMETRY'
        fr = N.new("ShaderNodeMapRange"); fr.inputs["From Min"].default_value = 0.6; fr.inputs["From Max"].default_value = 0.0
        L.new(at.outputs["Fac"], fr.inputs["Value"])
        fn2 = N.new("ShaderNodeTexNoise"); fn2.inputs["Scale"].default_value = 2.5; fn2.inputs["Detail"].default_value = 8
        L.new(tcw.outputs["Object"], fn2.inputs["Vector"])
        th = N.new("ShaderNodeMapRange"); th.inputs["From Min"].default_value = 1.25; th.inputs["From Max"].default_value = 1.5
        L.new(m_op(N, L, 'ADD', fn2.outputs["Fac"], fr.outputs[0]), th.inputs["Value"])
        fm = m_op(N, L, 'MULTIPLY', th.outputs[0], fr.outputs[0])
        fo = N.new("ShaderNodeBsdfPrincipled"); fo.inputs["Base Color"].default_value = (0.75, 0.8, 0.82, 1); fo.inputs["Roughness"].default_value = 0.7
        mx = N.new("ShaderNodeMixShader"); L.new(fm, mx.inputs[0]); L.new(b.outputs[0], mx.inputs[1]); L.new(fo.outputs[0], mx.inputs[2])
        L.new(mx.outputs[0], N["Material Output"].inputs["Surface"])
    return m
ocean.data.materials.append(make_water("Sea_Water"))
gt = bpy.data.node_groups.new("HullDistance", 'GeometryNodeTree')
gt.interface.new_socket("Geometry", in_out='INPUT', socket_type='NodeSocketGeometry')
gt.interface.new_socket("Geometry", in_out='OUTPUT', socket_type='NodeSocketGeometry')
GN, GL = gt.nodes, gt.links
gi = GN.new("NodeGroupInput"); go = GN.new("NodeGroupOutput")
oi = GN.new("GeometryNodeObjectInfo"); oi.inputs["Object"].default_value = hull; oi.transform_space = 'RELATIVE'
gp = GN.new("GeometryNodeProximity")
try: gp.target_element = 'FACES'
except Exception: pass
GL.new(oi.outputs["Geometry"], gp.inputs[0])
sa = GN.new("GeometryNodeStoreNamedAttribute"); sa.data_type = 'FLOAT'; sa.domain = 'POINT'; sa.inputs["Name"].default_value = "hull_dist"
GL.new(gi.outputs[0], sa.inputs["Geometry"]); GL.new(gp.outputs["Distance"], sa.inputs["Value"]); GL.new(sa.outputs[0], go.inputs[0])
ocean.modifiers.new("HullDistance", 'NODES').node_group = gt
bpy.ops.mesh.primitive_plane_add(size=400000, location=(0, 0, -1.6))
far = bpy.context.active_object; far.name = "Sea_Far"; far.data.materials.append(make_water("Sea_Far", foam=False))

wd = bpy.data.worlds.new("Sky"); sc.world = wd; wd.use_nodes = True
N, L = wd.node_tree.nodes, wd.node_tree.links
sky = N.new("ShaderNodeTexSky")
types = [i.identifier for i in sky.bl_rna.properties['sky_type'].enum_items]
for t in ['MULTIPLE_SCATTERING', 'NISHITA', 'SINGLE_SCATTERING']:
    if t in types: sky.sky_type = t; break
for attr, val in [("sun_elevation", math.radians(11)), ("sun_rotation", math.radians(107)), ("altitude", 20.0),
                  ("air_density", 1.0), ("aerosol_density", 1.0), ("ozone_density", 1.0), ("sun_disc", True)]:
    try: setattr(sky, attr, val)
    except Exception as e: log("sky attr", attr, e)
N["Background"].inputs["Strength"].default_value = 0.1
L.new(sky.outputs[0], N["Background"].inputs[0])

cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera")); COL.objects.link(cam); sc.camera = cam
def aim(loc, target, lens):
    cam.data.type = 'PERSP'; cam.location = Vector(loc); cam.data.lens = lens
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
SHOTS = {
    "hero":    ((33.0, -44.0, 5.0), (0.0, -3.0, 3.6), 50),
    "aerial":  ((-44.0, -40.0, 30.0), (0.0, 0.0, 1.5), 58),
    "stern":   ((-27.0, 44.0, 4.2), (0.0, 5.0, 3.0), 40),
    "profile": ((66.0, -1.5, 3.4), (0.0, -1.5, 3.6), 50),
    "pool":    ((-9.0, 12.5, 6.2), (1.0, 6.5, 1.6), 24),
    "salon":   ((0.9, -0.6, 3.55), (-0.3, -6.2, 2.95), 16),
    "skylounge": ((-1.45, -0.9, 5.8), (0.9, -5.0, 5.05), 16),
    "master":  ((1.5, 1.2, 0.35), (-0.3, -1.8, -0.3), 15),
    "hull":    ((-30.0, 30.0, -4.5), (0.0, 1.0, 0.2), 40),
    "bridge":  ((1.15, -9.25, 3.95), (-0.25, -12.4, 3.45), 15),
    "night":   ((-19.0, 33.0, 8.5), (-0.6, 3.5, 2.4), 42),
}
if VAR == "B": SHOTS["master"] = ((1.5, 1.2, 0.8), (-0.3, -1.8, 0.15), 15)
EXPO = {"salon": 0.15, "skylounge": 0.0, "master": 0.5, "bridge": 0.3}
# Tageszeiten: Sonnenhoehe (Grad), Sonnenrichtung (Grad), Himmelsstaerke, Belichtung, Dunst
LIGHT = {
    "hero":      (3.0, 107, 0.1, 1.3, 2.5),     # 06:10 Morgendaemmerung
    "bridge":    (9.0, 120, 0.1, 0.5, 1.0),     # 07:30
    "aerial":    (32.0, 60, 0.1, -0.2, 1.0),    # 10:00
    "hull":      (40.0, 235, 0.1, 0.0, 1.0),    # 11:15 Tauchgang
    "pool":      (56.0, 200, 0.1, -1.0, 1.0),   # 13:00
    "salon":     (26.0, 290, 0.1, 0.0, 1.0),    # 16:00
    "stern":     (6.0, 215, 0.1, 0.7, 1.5),     # 18:45 goldene Stunde
    "skylounge": (2.5, 200, 0.1, 1.5, 1.8),     # 19:50 Sonnenuntergang
    "night":     (-4.0, 215, 0.1, 3.4, 1.0),    # 21:30 blaue Stunde
    "master":    (-8.0, 250, 0.1, 0.5, 1.0),    # 23:00
}
cam.data.clip_end = 1e6
fill = bpy.data.objects.new("HullFill", bpy.data.lights.new("HullFill", 'AREA')); COL.objects.link(fill)
fill.data.energy = 9000; fill.data.size = 30; fill.data.color = (0.75, 0.88, 1.0); fill.location = (-22, 18, -20)
fill.rotation_euler = (Vector((0, 2, -1)) - fill.location).to_track_quat('-Z', 'Y').to_euler(); fill.hide_render = True
def night_windows(on):
    """Nachts leuchten die Scheiben milchig warm, der Innenraum bleibt verborgen."""
    for mt in bpy.data.materials:
        if not mt.node_tree: continue
        ns, lk = mt.node_tree.nodes, mt.node_tree.links
        em = ns.get("NightGlow")
        for t in [n for n in ns if n.type == "BSDF_TRANSPARENT"]:
            if on:
                if not em:
                    em = ns.new("ShaderNodeEmission"); em.name = "NightGlow"; em.inputs["Color"].default_value = (1.0, 0.55, 0.24, 1); em.inputs["Strength"].default_value = 0.12
                for l_ in list(t.outputs[0].links):
                    s_ = l_.to_socket; lk.remove(l_); lk.new(em.outputs[0], s_)
            elif em:
                for l_ in list(em.outputs[0].links):
                    s_ = l_.to_socket; lk.remove(l_); lk.new(t.outputs[0], s_)
DIM = {}
def set_light(name):
    el, rot, st, ex, haze = LIGHT.get(name, (11, 107, 0.1, 0.0, 1.0))
    sky.sun_elevation = math.radians(el); sky.sun_rotation = math.radians(rot)
    try: sky.aerosol_density = haze
    except Exception: pass
    wd.node_tree.nodes["Background"].inputs["Strength"].default_value = st
    fill.hide_render = (name != "hull")
    k = {"skylounge": 0.12, "bridge": 0.4, "master": 0.6}.get(name, 1.0)      # abends gedimmt
    for l_ in bpy.data.lights:
        if l_.type == 'AREA' and l_ != fill.data:
            l_["e0"] = l_.get("e0", l_.energy); l_.energy = l_["e0"] * k
    for nd in M_LED.node_tree.nodes:
        if nd.type == "EMISSION":
            DIM.setdefault(nd.name, nd.inputs["Strength"].default_value); nd.inputs["Strength"].default_value = DIM[nd.name] * k
    return ex
TINT = {}

# ---------------- orthographic profile for the plan (workbench, transparent) ----------------
def render_profile(path):
    for ob in (ocean, far): ob.hide_render = True
    sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading
    sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_object_outline = True; sh.object_outline_color = (0.08, 0.1, 0.14)
    try: sh.show_cavity = True
    except Exception: pass
    sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'
    cam.data.type = 'ORTHO'
    Pp = 1190.0 / 417.0
    w_mm = 417.0; h_mm = 103.0 + 30.0
    cam.data.ortho_scale = w_mm * S
    sc.render.resolution_x = 1190 * 2; sc.render.resolution_y = int(round(h_mm * Pp)) * 2
    ymid = (-220 + 197) / 2.0; zmid = (103.0 - 30.0) / 2.0
    cam.location = (-80.0, ymid * S, zmid * S); cam.rotation_euler = (math.radians(90), 0, math.radians(-90))
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)
    for ob in (ocean, far): ob.hide_render = False
    sc.render.film_transparent = False

prof_png = OUT + "/profile_ortho.png"
if MODE in ("preview", "final", "profile"):
    render_profile(prof_png)
    write_plan(OUT + "/Raumplan_Decks.svg", prof_png)
    log("plan written")

sc.render.engine = 'CYCLES'
pr = bpy.context.preferences.addons['cycles'].preferences
dev = None
for t in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
    try:
        pr.compute_device_type = t; pr.get_devices()
        if any(d.type == t for d in pr.devices):
            for d in pr.devices: d.use = (d.type == t)
            dev = t; break
    except Exception: pass
sc.cycles.device = 'GPU' if dev else 'CPU'
sc.cycles.samples = 256 if MODE == 'final' else 96
sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.01
sc.cycles.use_denoising = True; sc.cycles.max_bounces = 10
sc.render.resolution_x = 2560 if MODE == 'final' else 1280
sc.render.resolution_y = 1440 if MODE == 'final' else 720
try: sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
except Exception as e: log("view", e)
sc.render.image_settings.file_format = 'PNG'
log("device", dev, "objects", len(bpy.data.objects))
bpy.ops.wm.save_as_mainfile(filepath=OUT + f"/yacht_{VAR}_scene.blend")
if MODE != "profile":
    for name in SHOT_LIST:
        aim(*SHOTS[name]); sc.view_settings.exposure = set_light(name); ocean.hide_render = name in ("master", "hull"); far.hide_render = (name == "hull"); sc.render.film_transparent = (name == "hull"); sc.render.image_settings.color_mode = "RGBA" if name == "hull" else "RGB"
        for mt in bpy.data.materials:
            if mt.node_tree:
                for nd in mt.node_tree.nodes:
                    if nd.type == "BSDF_TRANSPARENT":
                        k_ = (mt.name, nd.name); TINT.setdefault(k_, tuple(nd.inputs["Color"].default_value))
                        nd.inputs["Color"].default_value = TINT[k_] if name in EXPO else (0, 0, 0, 1)
                    elif nd.type == "FRESNEL":
                        nd.inputs["IOR"].default_value = {"bridge": 1.03, "skylounge": 1.12}.get(name, 1.52) if name in EXPO else 60.0
                    elif nd.type == "BSDF_GLOSSY" and mt.name != "Stainless":
                        nd.inputs["Color"].default_value = (1, 1, 1, 1) if name in EXPO else (0.4, 0.46, 0.53, 1)
                        nd.inputs["Roughness"].default_value = 0.015 if name in EXPO else 0.005
        if name == "night":
            night_windows(True)
            for mt in bpy.data.materials:
                if mt.node_tree and mt.node_tree.nodes.get("NightGlow"):
                    for nd in mt.node_tree.nodes:
                        if nd.type == "FRESNEL": nd.inputs["IOR"].default_value = 1.5
        sc.render.filepath = f"{OUT}/{VAR}_{name}{'' if MODE == 'final' else '_prev'}.png"
        bpy.ops.render.render(write_still=True)
        if name == "night": night_windows(False)
        log("rendered", name)
LOG.close()
