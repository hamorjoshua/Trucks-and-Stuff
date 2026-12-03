"""Tileable desk materials and distressed ink. Run with Python 3 and Pillow."""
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
