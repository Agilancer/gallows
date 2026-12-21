"""Build the menu art: the title logo and each club's star portrait for the club select screen.
Usage: python -I tools/build_menu_art.py <Fantasy-Baseball-360.zip> <logo.png> <out_assets_dir>"""
import io, os, re, sys, zipfile
from PIL import Image

src_zip, logo_png, out = sys.argv[1:4]
os.makedirs(os.path.join(out, 'clubs'), exist_ok=True)

# Logo: trim the empty margin, then a full size and a phone size.
logo = Image.open(logo_png).convert('RGBA')
logo = logo.crop(logo.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox())
for w, name in ((1400, 'logo.webp'), (760, 'logo-760.webp')):
    im = logo.resize((w, round(logo.height * w / logo.width)), Image.LANCZOS)
    im.save(os.path.join(out, name), 'WEBP', quality=80, method=6)

# Club portraits: the star's batting pose, full height for the hero card and a base-less crop for the grid tile.
z = zipfile.ZipFile(src_zip)
for n in sorted(z.namelist()):
    m = re.match(r'Players/\d+-([^/]+)/S-[^/]+/[^/]+-Batting\.png$', n)
    if not m:
        continue
    key = m.group(1).lower()
    im = Image.open(io.BytesIO(z.read(n))).convert('RGBA')
    im = im.crop(im.getchannel('A').getbbox())
    hero = im.copy()
    hero.thumbnail((720, 720), Image.LANCZOS)
    hero.save(os.path.join(out, 'clubs', f'{key}.webp'), 'WEBP', quality=86, method=6)
    tile = im.crop((0, 0, im.width, round(im.height * 0.8)))  # drop the round base
    tile.thumbnail((240, 240), Image.LANCZOS)
    tile.save(os.path.join(out, 'clubs', f'{key}-tile.webp'), 'WEBP', quality=84, method=6)
    print(key, hero.size, tile.size)
