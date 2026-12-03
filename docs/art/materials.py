"""Desk materials: orthographic, directly overhead plan view, no perspective.
Light from top left. Run with Python 3 and Pillow before orthographic.py.
"""
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw
from math import sin, tau

dest = Path(__file__).resolve().parents[2] / "public/office"
rng = Random(1843)
size = 192
fibre = Image.new("RGBA", (size, size))
draw = ImageDraw.Draw(fibre)
for _ in range(3600):
    x, y = rng.randrange(size), rng.randrange(size)
    dx, dy = rng.randrange(-4, 5), rng.randrange(-2, 3)
    ink = rng.choice([(83, 49, 16, 25), (255, 255, 238, 83), (123, 82, 38, 16)])
    for ox in [0, -size, size]:
        for oy in [0, -size, size]:
            draw.line((x+ox, y+oy, x+ox+dx, y+oy+dy), fill=ink)
fibre.save(dest / "fibre.png", optimize=True)
wood = Image.new("RGB", (size, size))
for y in range(size):
    for x in range(size):
        phase = tau*x/size
        wave = y + 2.5*sin(phase) + 2*sin(phase*2 + tau*y/size)
        grain = int(4*sin(wave*tau/8) + 2*sin(wave*tau/3) + rng.randrange(-3,4))
        wood.putpixel((x,y), (102+grain,72+grain,49+grain))
wood.save(dest / "desk.webp", lossless=True)
mask = Image.new("RGBA", (96, 40), "black")
d = ImageDraw.Draw(mask)
for _ in range(180):
    x, y = rng.randrange(96), rng.randrange(40)
    d.line((x,y,x+rng.randrange(3),y),fill=(0,0,0,rng.randrange(5,157)))
mask.save(dest / "ink.png")

# A nine-slice moulding: use the distance to the nearest edge to mitre the
# four rails, run the grain along each rail and light the bevel from the left.
frame = Image.new('RGBA', (144,144))
for y in range(144):
    for x in range(144):
        edges = [y,x,143-y,143-x]
        d = min(edges)
        if d >= 27:
            continue
        side = edges.index(d)
        along = x if side in (0,2) else y
        highlight = (11 if side < 2 else -11) * (1 if d < 14 else -1)
        grain = int(5*sin(d*1.7+sin(along/30)*.7) + rng.randrange(-4,5))
        relief = {0:-35,1:26,2:17,6:-13,7:15,19:-16,20:18,24:19,25:-24,26:-38}.get(d,0)
        frame.putpixel((x,y), tuple(max(0,min(255,c+grain+relief+highlight)) for c in (133,92,53))+(255,))
frame.save(dest / 'survey-frame.png')
