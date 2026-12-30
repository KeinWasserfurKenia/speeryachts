import bpy, sys, math, time, os
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import warp
a = sys.argv[sys.argv.index('--') + 1:]
VAR, SHOTS_ARG, RESX, SAMPLES, OUT = a[0], a[1].split(','), int(a[2]), int(a[3]), a[4]
ENH = len(a) > 5 and a[5] == 'enh'
BLEND_DIR = os.environ.get('BLEND_DIR', '/home/user/speeryachts/modell')
bpy.ops.wm.open_mainfile(filepath=os.path.join(BLEND_DIR, f'yacht_{VAR}.blend'))
sc = bpy.context.scene
print('warped', warp.warp_scene(bpy), 'gaps', warp.fill_lounge_gaps(bpy), 'bridge', warp.fix_bridge(bpy))
cam = sc.camera; ocean = bpy.data.objects['Ocean']; far = bpy.data.objects['Sea_Far']; fill = bpy.data.objects['HullFill']
wd = sc.world; sky = [n for n in wd.node_tree.nodes if n.type == 'TEX_SKY'][0]
M_LED = bpy.data.materials['LED_Strip']
def aim(loc, target, lens):
    cam.data.type = 'PERSP'; cam.location = Vector(loc); cam.data.lens = lens
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
SHOTS = {
    "hero":    ((33.0, -44.0, 5.0), (0.0, -3.0, 3.6), 50),
    "aerial":  ((-44.0, -40.0, 30.0), (0.0, 0.0, 1.5), 58),
    "stern":   ((-27.0, 44.0, 4.2), (0.0, 5.0, 3.0), 40),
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
LIGHT = {"hero": (3.0, 107, 0.1, 1.3, 2.5), "bridge": (9.0, 120, 0.1, 0.5, 1.0), "aerial": (32.0, 60, 0.1, -0.2, 1.0), "hull": (40.0, 235, 0.1, 0.0, 1.0),
         "pool": (56.0, 200, 0.1, -1.0, 1.0), "salon": (26.0, 290, 0.1, 0.0, 1.0), "stern": (6.0, 215, 0.1, 0.7, 1.5), "skylounge": (2.5, 200, 0.1, 1.5, 1.8),
         "night": (-4.0, 215, 0.1, 3.4, 1.0), "master": (-8.0, 250, 0.1, 0.5, 1.0)}
def night_windows(on):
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
    k = {"skylounge": 0.12, "bridge": 0.4, "master": 0.6}.get(name, 1.0)
    for l_ in bpy.data.lights:
        if l_.type == 'AREA' and l_ != fill.data:
            l_["e0"] = l_.get("e0", l_.energy); l_.energy = l_["e0"] * k
    for nd in M_LED.node_tree.nodes:
        if nd.type == "EMISSION":
            DIM.setdefault(nd.name, nd.inputs["Strength"].default_value); nd.inputs["Strength"].default_value = DIM[nd.name] * k
    return ex
TINT = {}
if ENH:
    import enhance; enhance.setup(bpy, sc, VAR)
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES
try:
    pr = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        pr.compute_device_type = t; pr.get_devices()
        if any(d.type == t for d in pr.devices):
            for d in pr.devices: d.use = (d.type == t)
            sc.cycles.device = 'GPU'; print('DEVICE', t, flush=True); break
except Exception as e: print('GPU nicht nutzbar', e)
sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.015
sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'
sc.render.resolution_x = RESX; sc.render.resolution_y = RESX * 9 // 16; sc.render.resolution_percentage = 100
sc.render.threads_mode = 'AUTO'
sc.render.image_settings.file_format = 'PNG'
for name in SHOTS_ARG:
    t0 = time.time()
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
    if ENH: enhance.per_shot(bpy, sc, name)
    sc.render.filepath = f"{OUT}/{VAR}_{name}.png"
    bpy.ops.render.render(write_still=True)
    if name == "night": night_windows(False)
    print('RENDERED', name, round(time.time() - t0), 's', flush=True)
