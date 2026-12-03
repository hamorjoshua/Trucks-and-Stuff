"""Mounted key board. Orthographic, straight-on front elevation, top-left light."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

art = Path(__file__).resolve().parents[2] / "public/office"
leather = Image.open(art/"key-stock.webp").convert("L")
swatch = np.asarray(leather.crop((135,42,282,151)), dtype=float)
swatch -= swatch.mean()
for name,w,h,color in [("standard",176,220,(191,144,83)),("flatbed",116,132,(193,132,88)),("reefer",116,132,(157,161,118))]:
    w,h=w*3,h*3
    face=Image.new("RGBA",(w,h))
    draw=ImageDraw.Draw(face)
    # The crimped grommet sits in a hole punched through the leather.
    draw.rounded_rectangle((3,3,w-4,h-4),radius=20,fill=color,outline="#775e40",width=4)
    draw.rounded_rectangle((13,13,w-14,h-14),radius=14,outline="#886d4b",width=2)
    for x in range(29,w-32,14):
        for y in (16,h-17): draw.line((x,y,x+8,y+1),fill="#e1bd90",width=2)
    for y in range(27,h-30,14):
        for x in (16,w-17): draw.line((x,y,x+1,y+8),fill="#dec19a",width=2)
    draw.ellipse((41,29,67,55),fill=(0,0,0,0))
    pixels=np.array(face)
    grain=np.tile(swatch,(h//len(swatch)+1,w//swatch.shape[1]+1))[:h,:w]
    pixels[:,:,:3]=np.clip(pixels[:,:,:3].astype(float)+grain[:,:,None],0,255)
    Image.fromarray(pixels).save(art/("hanging-"+name+".webp"),lossless=True)

# A recessed bore catches light on its lower-right inner rim.
tile=np.asarray(Image.open(art/"board-fibre.png").convert("RGB"),dtype=float)
y,x=np.indices(tile.shape[:2])
dx,dy=x%72-36,y%72-36
r=np.hypot(dx,dy)
depth=np.clip(9.7-r,0,1)[:,:,None]
light=np.clip((dx+dy)/12,0,1)
interior=np.array([49,39,32])+np.clip((r-4)/4,0,1)[:,:,None]*light[:,:,None]*[84,68,48]
tile=tile*(1-depth)+interior*depth
rim=np.clip(1-abs(r-9.5)/1.6,0,1)
tile+=(rim*(5+light*32))[:,:,None]
Image.fromarray(tile.clip(0,255).astype("uint8")).save(art/"peg-grid.png")
