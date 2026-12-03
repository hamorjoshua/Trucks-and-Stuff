"""Extract illustrated plates from the two archived ImageGen masters (Pillow)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

sources = Path(__file__).resolve().parent / 'masters'
dest = sources.parents[2] / 'public/office'

def cut(image, box, name):
    # Key only the exterior studio paper. Light paint and enclosed highlights
    # remain opaque, including the cream time card and the binder page.
    rgb = image.crop(box).convert('RGB')
    white = rgb.convert('L').point(lambda v: 255 if v >= 236 else 0)
    padded = Image.new('L', (rgb.width+2, rgb.height+2), 255)
    padded.paste(white, (1,1))
    ImageDraw.floodfill(padded, (0,0), 128)
    alpha = padded.crop((1,1,rgb.width+1,rgb.height+1)).point(lambda v: 0 if v == 128 else 255)
    alpha = alpha.filter(ImageFilter.MedianFilter(3))
    rgb.putalpha(alpha.filter(ImageFilter.GaussianBlur(.45)))
    rgb.crop(alpha.getbbox()).save(dest / (name+'.webp'), quality=94, method=6)

freight = Image.open(sources / 'freight.webp')
rows = [
    ['truck-standard','truck-flatbed','truck-refrigerated','clock'],
    ['cargo-food','cargo-materials','cargo-beams',None],
    ['mark-supplier','mark-depot','mark-market','mark-site'],
    ['seal-quarry','seal-westbank','seal-fairhaven','seal-tideway']
]
# Gutters follow the actual printed rows in the master.
ys = [0,327,639,955,1254]
xs = [0,316,630,944,1254]
for row,names in enumerate(rows):
    for col,name in enumerate(names):
        if name:
            cut(freight,(xs[col],ys[row],xs[col+1],ys[row+1]),name)

hardware = Image.open(sources / 'hardware.webp')
hardware.crop((2,3,1252,590)).save(dest/'hardboard.webp', quality=88)
cut(hardware,(0,611,1254,1254),'binder')
