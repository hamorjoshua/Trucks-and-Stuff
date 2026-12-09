"""Brass receipt spindle, viewed from the desk, and punched fleet-ticket stock."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

art=Path(__file__).resolve().parents[2]/'public/office'
y,x=np.indices((216,168))
r=np.hypot((x-83)/71,(y-161)/32)
rng=np.random.default_rng(1953)
brass=np.array([152,117,61])
light=15*np.sin(r*6)-14*(x-83)/71-19*(y-161)/32
light+=30*np.exp(-((r-.86)/.04)**2)-25*np.exp(-((r-.96)/.035)**2)
pixels=np.zeros((216,168,4),dtype=np.uint8)
def paint(mask,tone):
    texture=tone+rng.normal(0,4,x.shape)
    pixels[mask,:3]=np.clip(brass+texture[mask,None],0,255)
    pixels[mask,3]=255
paint(r<1,light)
# Tapered polished rod angled into the paper stack, anchored in its cast foot.
center=63+(y-8)*.127
width=(y-8)*.046
shaft=(abs(x-center)<width)&(y>=8)&(y<=161)
paint(shaft,18+73*np.cos((x-center+2)/np.maximum(width,1)*2)-.13*y)
Image.fromarray(pixels).save(art/'receipt-spike.png')
stock=Image.open(art/'key-stock.webp').convert('RGBA')
stock=stock.crop((int(stock.width*.22),int(stock.height*.12),int(stock.width*.82),int(stock.height*.88))).resize((285,309),Image.Resampling.LANCZOS)
mask=Image.new('L',stock.size);d=ImageDraw.Draw(mask)
d.rounded_rectangle((2,2,282,306),radius=16,fill=255)
d.ellipse((133,15,151,33),fill=0)
stock.putalpha(mask)
d=ImageDraw.Draw(stock);d.rounded_rectangle((7,7,277,301),radius=13,outline='#7a5839',width=2)
stock.save(art/'fleet-tag.png')
