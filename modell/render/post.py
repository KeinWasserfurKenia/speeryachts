"""Kamera-Look: leichte Lichthöfe um helle Stellen, Vignette, feines Filmkorn. Dann 1920x1080 fürs Web."""
import sys, numpy as np
from PIL import Image, ImageFilter
def process(src, dst):
    im = Image.open(src)
    alpha = im.getchannel('A') if im.mode == 'RGBA' else None
    rgb = im.convert('RGB').resize((1920, 1080), Image.LANCZOS)
    a = np.asarray(rgb).astype(np.float32) / 255.0
    if alpha is None:
        lum = a.mean(axis=2, keepdims=True)
        hi = np.clip((lum - 0.78) / 0.22, 0, 1) * a
        glow = np.asarray(Image.fromarray((hi * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(18))).astype(np.float32) / 255.0
        a = 1 - (1 - a) * (1 - glow * 0.35)
        h, w = a.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]
        r = np.sqrt(((xx - w / 2) / (w / 2)) ** 2 + ((yy - h / 2) / (h / 2)) ** 2)
        a = a * (1 - 0.16 * np.clip(r - 0.55, 0, 1) ** 1.6)[..., None]
        rng = np.random.default_rng(3); a = a + rng.normal(0, 0.008, a.shape[:2])[..., None]
    out = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    if alpha is not None:
        out.putalpha(alpha.resize((1920, 1080), Image.LANCZOS)); out.save(dst, 'WEBP', quality=82, method=6)
    else:
        out.save(dst, 'JPEG', quality=84, optimize=True, progressive=True)
if __name__ == '__main__':
    import os
    src_dir, dst_root = sys.argv[1], sys.argv[2]
    for v in ('A', 'B'):
        for n in ('hero', 'bridge', 'aerial', 'hull', 'pool', 'salon', 'stern', 'skylounge', 'night', 'master'):
            ext = 'webp' if n == 'hull' else 'jpg'
            dst = os.path.join(dst_root, v, f'{n}.{ext}')
            process(os.path.join(src_dir, f'{v}_{n}.png'), dst)
            print(v, n, os.path.getsize(dst) // 1024, 'KB')
