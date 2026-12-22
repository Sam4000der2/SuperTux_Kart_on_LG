"""Convert the supplied SuperTuxKart 0.4 source distribution for webOS."""
from pathlib import Path
import base64, csv, io, json, re, shutil, subprocess
from collections import defaultdict
import numpy as np
from PIL import Image
from sounds import write_effects
from effects import particle_settings
from scenery import atlas, decorate, particles

root = Path(__file__).resolve().parents[1]
src = root / '.build/classic'
current = root.parent / 'original/stk-code/data'
data = src / 'data'
out = root / 'app/assets'
out.mkdir(parents=True, exist_ok=True)
textures = {}
models = {}
tracks = {}
karts = []
cups = []
titles = dict(lighthouse='Am Leuchtturm', race='Rennstrecke', beach='Am Strand',
              startrack='Sternenbahn', islandtrack='Die Insel', volcano='Vulkan',
              subseatrack='Unter Wasser', littlevolcano='Kleiner Vulkan',
              sandtrack='Wanderdünen', gownsbow='Gowns Bogen', geekopeak='Geeko-Gipfel',
              bsodcastle='Burg BSOD', tuxtrack='Tux-Autobahn', olivermath='Olivers Mathestunde')


def encode(raw):
    return base64.b64encode(raw).decode('ascii')


def texture(name):
    if not name or name in textures:
        return
    img = Image.open(src / 'images' / name).convert('RGBA')
    size = tuple(min(512, 2**round(np.log2(n))) for n in img.size)
    if size != img.size:
        img = img.resize(size, Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format='WEBP', quality=92)
    textures[name] = 'data:image/webp;base64,' + encode(buf.getvalue())


def ac3d(path, groups, offset=(0, 0, 0), yaw=0):
    """Expand AC3D scene graph, keeping original UV transforms and face materials."""
    lines = iter((src / 'models' / path).read_text('latin1').splitlines())
    materials = []
    for line in lines:
        if line.startswith('MATERIAL '):
            materials.append(np.array(line.split(' rgb ')[1].split()[:3], float))
        if line.startswith('OBJECT '):
            break

    def obj(parent, origin):
        rot, loc, tex, rep, shift = np.eye(3), np.zeros(3), '', (1, 1), (0, 0)
        for line in lines:
            key, _, arg = line.strip().partition(' ')
            if key == 'data':
                next(lines)
            elif key == 'texture':
                tex = arg.strip('"').split('images/')[-1]
                texture(tex)
            elif key == 'texrep':
                rep = np.fromstring(arg, sep=' ')
            elif key == 'texoff':
                shift = np.fromstring(arg, sep=' ')
            elif key == 'rot':
                rot = np.fromstring(arg, sep=' ').reshape(3, 3)
            elif key == 'loc':
                loc = np.fromstring(arg, sep=' ')
            elif key == 'numvert':
                pts = np.array([next(lines).split()[:3] for _ in range(int(arg))], float)
                if len(pts):
                    pts = (pts @ rot + loc) @ parent + origin
            elif key == 'numsurf':
                for _ in range(int(arg)):
                    typ = int(next(lines).split()[1], 0)
                    mat = int(next(lines).split()[1])
                    n = int(next(lines).split()[1])
                    refs = np.array([next(lines).split()[:3] for _ in range(n)], float)
                    if typ & 15 or n < 3:
                        continue
                    coords = pts[refs[:, 0].astype(int)]
                    uv = refs[:, 1:] * rep + shift
                    for i in range(1, n-1):
                        for j in (0, i, i+1):
                            groups[tex].append((*coords[j], *uv[j], *materials[mat]))
            elif key == 'kids':
                for _ in range(int(arg)):
                    assert next(lines).startswith('OBJECT ')
                    obj(rot @ parent, loc @ parent + origin)
                return
        raise ValueError(path)

    c, s = np.cos(np.radians(yaw)), np.sin(np.radians(yaw))
    obj(np.array([[c, s, 0], [0, 0, 1], [s, -c, 0]]), np.array(offset))


def mesh(key, groups, kart=False):
    """Bake lighting and batch by texture. One vertex = xyz uv (floats) + RGBA."""
    all_pts = np.array([v[:3] for part in groups.values() for v in part])
    lo, hi = all_pts.min(axis=0), all_pts.max(axis=0)
    chunks = []
    batches = []
    for tex, part in groups.items():
        v = np.array(part)
        if kart:
            v[:, :3] -= [(lo[0]+hi[0])/2, (lo[1]+hi[1])/2, lo[2]]
            v[:, :3] *= min(2.05 / (hi[1]-lo[1]), 1.65 / (hi[2]-lo[2]))
        a, b, d = v[0::3, :3], v[1::3, :3], v[2::3, :3]
        normal = np.cross(b-a, d-a)
        normal /= np.maximum(1e-8, np.linalg.norm(normal, axis=1))[:, None]
        shade = 0.76 + 0.32 * np.abs(normal @ [-.38, -.41, .83])
        if 'sky' in tex or 'lava' in tex:
            shade[:] = 1
        if key in titles and tex not in ('festival','chess.rgb'):
            # Directional bounce light and a surface-specific palette.
            tone = {'grass.rgb':(.98,1.32,.81), 'track.rgb':(.87,.91,1.06),
                    'track2.rgb':(.85,.91,1.06), 'dirt.rgb':(1.34,1.16,.94),
                    'sandgrass.rgb':(1.1,1.25,.84), 'lighthouse_sky.rgb':(.75,.97,1.18),
                    'stonegrass.rgb':(.9,1.18,.92), 'lava.rgb':(1.4,.84,.55)}.get(tex,(1,1,1))
            v[:,5:] *= tone
        if tex == 'festival':
            shade[:] = 1
        color = np.clip(v[:, 5:] * shade.repeat(3)[:, None] * 255, 0, 255)
        packed = np.zeros((len(v), 24), np.uint8)
        packed[:, :20] = v[:, :5].astype('<f4').view(np.uint8)
        packed[:, 20:23] = color
        packed[:, 23] = 255
        chunks.append(packed.tobytes())
        batches.append([tex, len(v)])
    models[key] = [batches, encode(b''.join(chunks))]
    return all_pts.reshape(-1, 3, 3)


def string_field(file, name):
    return re.search(r'\(' + name + r'\s+"([^"]+)"', file.read_text('latin1'))[1]


def course(key):
    groups, items = defaultdict(list), []
    for row in csv.reader((data / (key+'.loc')).read_text().splitlines()):
        if not row or row[0].startswith('#'):
            continue
        name = row[0]
        if name.endswith('HERRING') or name == 'zipper.ac':
            items.append([name[0], float(row[1]), float(row[2])])
        elif name.endswith('.ac') and name not in ('roadblock.ac', 'roadcone.ac'):
            x, y, z, heading = [float(f) if f != '{}' else 0 for f in row[1:5]]
            ac3d(name, groups, (x, y, z), heading)
    # The original translucent dust layer would occlude vehicles in the
    # opaque track pass. Keep the underlying sand as the driving surface.
    groups.pop('fuzzy_sand.rgb', None)
    faces = np.array([v[:3] for part in groups.values() for v in part]).reshape(-1,3,3)
    left, right = [np.loadtxt(data / (key+'.drv'+side), delimiter=',') for side in 'lr']
    route = (left + right) / 2
    width = np.clip(np.linalg.norm(left-right, axis=1)*.44, 1.65, 5)
    nodes = np.column_stack((route, width))
    # Distance parameter for the closed ribbon. Sample the road surface below
    # the driveline, which can run above or below the actual terrain.
    nodes = np.vstack((nodes, nodes[0]))
    arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(nodes[:, :3], axis=0), axis=1))]
    dist = np.linspace(0, arc[-1], int(arc[-1]), endpoint=False)
    path = np.array([np.interp(dist, arc, col) for col in nodes.T]).T
    a, b, c = faces.transpose(1, 0, 2)
    u, v = b-a, c-a
    det = u[:, 0]*v[:, 1] - u[:, 1]*v[:, 0]
    valid = np.abs(det) > 1e-6
    det[~valid] = 1
    # Use local lateral samples to keep the wheels on banked curves.
    tangent = np.roll(path[:, :2], -2, axis=0)-np.roll(path[:, :2], 2, axis=0)
    normal = tangent[:, ::-1]*[1,-1]/np.linalg.norm(tangent, axis=1)[:,None]
    def height(p):
        x, y = p[0]-a[:, 0], p[1]-a[:, 1]
        f = (x*v[:, 1]-y*v[:, 0])/det
        g = (y*u[:, 0]-x*u[:, 1])/det
        hit = valid & (f >= -1e-5) & (g >= -1e-5) & (f+g <= 1.00001)
        z = (a[:, 2]+u[:, 2]*f+v[:, 2]*g)[hit]
        if len(z):
            near = z[np.argmin(abs(z-p[2]))]
            if abs(near-p[2]) < 2.0:
                return near
        return p[2]
    path[:, 2] = [height(p) for p in path]
    banks = []
    for p, direction in zip(path, normal):
        probe = np.r_[direction*1.25, 0, 0]
        banks.append(np.clip((height(p+probe)-height(p-probe))/2.5, -.23, .23))
    path = np.column_stack((path, banks))
    for k in (2,4):
        col = path[:, k]
        path[:, k] = (np.roll(col,1)+2*col+np.roll(col,-1))/4
    if 'chess.rgb' in groups:
        finish = np.array(groups['chess.rgb'])[:, :3].mean(axis=0)
        start = np.linalg.norm(path[:, :3]-finish, axis=1).argmin()
        path = np.roll(path, -start, axis=0)
    decorate(key,path,groups['festival'])
    mesh(key,groups)
    print(key, len(faces), 'triangles, max slope', round(max(abs(np.diff(path[:,2]))), 2))
    definition = (data/(key+'.track')).read_text('latin1')
    songs = re.findall(r'"oggs/([^"]+)\.ogg"', definition.replace(chr(92), ''))
    tracks[key] = dict(name=titles[key], path=path.round(3).tolist(), items=items,
                       music=songs[0], playlist=songs)


buf = io.BytesIO()
atlas(current/'ttf/SigmarOne.otf').save(buf, format='WEBP', quality=94)
textures['festival'] = 'data:image/webp;base64,' + encode(buf.getvalue())
buf = io.BytesIO()
extra_icons = ['cake-icon', 'plunger-icon', 'bubblegum-icon', 'swatter-icon', 'parachute-icon']
particles(current/'gui/icons'/(f+'.png') for f in extra_icons).save(buf, format='WEBP', lossless=True)
textures['effects'] = 'data:image/webp;base64,' + encode(buf.getvalue())
for key in titles:
    course(key)
# Keep the stored driver indices from 0.1.0 independent of directory order.
kart_ids = ('tuxkart', 'pennykart', 'yetikart', 'sushikart', 'dinokart', 'nolokkart',
            'eviltux', 'mriceblock', 'wilber', 'hexleykart', 'skirpy')
for kart_id in kart_ids:
    file = data / (kart_id+'.tkkf')
    groups = defaultdict(list)
    ac3d(string_field(file, 'model-file'), groups)
    mesh(file.stem, groups, True)
    karts.append(dict(id=file.stem, name=string_field(file, 'name')))
    Image.open(src/'images'/string_field(file,'icon-file')).save(out/(file.stem+'.png'))
for code, model in dict(R='bonusblock', G='banana', S='silvercoin', Y='goldcoin').items():
    groups = defaultdict(list)
    ac3d('herrings/'+model+'.ac', groups)
    mesh(code, groups)
for key, label in [('island','Insel-Cup'), ('volcano','Vulkan-Cup'), ('tuxkart','Tux-Cup'),
                   ('gotm','Klassik-Cup'), ('all','Marathon')]:
    cup = (data/(key+'.cup')).read_text()
    ids = re.findall(r'"(\w+)"', re.search(r'\(tracks ([^)]+)', cup)[1])
    laps = list(map(int, re.search(r'\(laps ([^)]+)', cup)[1].split()))
    assert len(ids) == len(laps) and set(ids) <= tracks.keys()
    cups.append(dict(name=label, tracks=ids, laps=laps))

cfg = (data/'stk_config.data').read_text()
params = {k:list(map(float,re.search(r'\('+k+r'\s+([0-9. ]+)',cfg)[1].split()))
          for k in ['maximum-speed','time-full-steer','gear-switch-ratio','gear-power-increase',
                    'bullet-engine-power','bullet-mass','brake-factor','zipper-time']}
params['fx'] = particle_settings(current/'gfx')
for name, obj in dict(tracks=tracks, karts=karts, cups=cups, params=params,
                      models=models, textures=textures).items():
    (out/(name+'.js')).write_text('const '+name+'='+json.dumps(obj,separators=(',',':'))+';\n')
write_effects(out)
for music in {'main_theme'} | {song for t in tracks.values() for song in t['playlist']}:
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i',src/'oggs'/(music+'.ogg'),
                    '-map_metadata','-1','-b:a','112k',out/(music+'.mp3')],check=True)
for wav in (src/'wavs/tintagel').glob('*.wav'):
    shutil.copyfile(wav,out/wav.name)
for f in ['logo','nitro','banana','gift','cup_gold','zipper_collect','bowling-icon','shield-icon', *extra_icons]:
    shutil.copyfile(current/'gui/icons'/(f+'.png'),out/(f+'.png'))
for f in ['SigmarOne.otf', 'Cantarell-Regular.otf']:
    shutil.copyfile(current/'ttf'/f, out/f)
for size, name in [(80,'icon'),(130,'largeIcon')]:
    Image.open(current/'supertuxkart_256.png').resize((size,size),Image.Resampling.LANCZOS).save(out.parent/(name+'.png'))
for f, name in [(src/'COPYING','GPL-2'),(data/'CREDITS','Credits'),(data/'licenses','Classic'),
                (current/'gui/icons/licenses.txt','Icons'),(current/'ttf/LICENSE','Fonts'),
                (current/'ttf/SIL Open Font License.txt','OFL'), (src/'wavs/tintagel/README','Sound'),
                (current.parent/'COPYING','GPL-3')]:
    shutil.copyfile(f,out/(name+'.txt'))
