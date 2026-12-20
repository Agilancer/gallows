"""Convert the source art (extracted zips) into web-sized WebP assets + manifest.
Usage: python -I tools/build_assets.py <x360_dir> <stadium_dir> <out_public_assets>"""
import csv, json, os, sys, re
from PIL import Image
x360, xstad, out = sys.argv[1:4]
BASE_W = 190  # px width of the miniature's base after scaling
man = {}
with open(os.path.join(x360, 'Player-Index.csv'), encoding='utf-8-sig') as f:
    for r in csv.DictReader(f):
        team = re.sub(r'[^a-z]+', '-', r['team'].lower()).strip('-')
        key = f"{team}/{r['profile']}-{r['pose'].lower()}"
        im = Image.open(os.path.join(x360, r['file'])).convert('RGBA')
        s = BASE_W / float(r['base_width'])
        w, h = max(1, round(im.width * s)), max(1, round(im.height * s))
        im = im.resize((w, h), Image.LANCZOS)
        dst = os.path.join(out, 'players', key + '.webp')
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        im.save(dst, 'WEBP', quality=86, method=6)
        man[key] = {'w': w, 'h': h, 'ax': round(float(r['base_mid_x']) * s, 1),
                    'ay': round(float(r['base_bottom_y']) * s, 1), 'name': r['player']}
json.dump({'baseW': BASE_W, 'sprites': man}, open(os.path.join(out, 'players', 'manifest.json'), 'w'))
fields = {}
with open(os.path.join(xstad, 'Field-Coordinates.csv'), encoding='utf-8-sig') as f:
    for r in csv.DictReader(f):
        key = r['team'].lower()
        im = Image.open(os.path.join(xstad, 'Transparent', r['team'] + '.png')).convert('RGBA')
        im.save(os.path.join(out, 'stadiums', key + '.webp'), 'WEBP', quality=90, method=6)
        fields[key] = {'name': r['stadium'], 'w': int(r['width']), 'h': int(r['height']),
                       'home': [int(r['home_x']), int(r['home_y'])], 'first': [int(r['first_x']), int(r['first_y'])],
                       'second': [int(r['second_x']), int(r['second_y'])], 'third': [int(r['third_x']), int(r['third_y'])],
                       'rubber': [int(r['pitching_rubber_x']), int(r['pitching_rubber_y'])]}
json.dump(fields, open(os.path.join(out, 'stadiums', 'fields.json'), 'w'), indent=1)
print(len(man), 'sprites', len(fields), 'stadiums')
