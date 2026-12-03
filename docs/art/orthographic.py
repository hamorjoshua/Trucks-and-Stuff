"""Round-six drawing briefs. Wall: orthographic, straight-on front elevation.
Desk: orthographic, directly overhead plan view, no perspective. Light from top left.
Run after plates.py. All hardware is drawn on one XY plane at native resolution.
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

art = Path(__file__).resolve().parents[2] / "public/office"
rng = np.random.default_rng(616)
paper = Image.open(art / "bond-grain.png").convert("L")
grain = np.asarray(paper, dtype=float)
grain -= grain.mean()
ink = "#302c23"
cream = "#f3e4ba"
brass = "#b29354"
green = "#304b41"


def canvas(w, h):
    global im, d
    im = Image.new("RGBA", (w, h))
    d = ImageDraw.Draw(im)


def finish(name, roughness=1):
    a = np.array(im)
    h, w = a.shape[:2]
    stock = np.tile(grain, (1+h//grain.shape[0], 1+w//grain.shape[1]))[:h,:w]
    mottling = Image.fromarray(rng.integers(0, 255, (h//30+1,w//30+1), dtype=np.uint8))
    tone = (np.asarray(mottling.resize((w,h), Image.Resampling.BICUBIC), dtype=float)-128)/22
    wear = (stock*1.3 + tone + rng.normal(0,3,(h,w)))*roughness
    if name.startswith("tag-"):
        leather = Image.open(art/"key-stock.webp").convert("L")
        x,y = leather.size
        sample = leather.crop((x//3,y//4,2*x//3,3*y//4))
        noise = np.asarray(sample, dtype=float)
        wear += np.tile(noise-noise.mean(), (1+h//noise.shape[0],1+w//noise.shape[1]))[:h,:w]*.8
    a[:,:,:3] = np.clip(a[:,:,:3].astype(float)+wear[:,:,None],0,255)
    Image.fromarray(a).save(art/(name+".webp"),lossless=True)


def rect(box, color, outline=None, width=1, radius=3):
    d.rounded_rectangle(box, radius=radius, fill=color, outline=outline, width=width)


def disc(x,y,r,color,outline=None,width=1):
    d.ellipse((x-r,y-r,x+r,y+r),fill=color,outline=outline,width=width)


def screw(x,y,r=7):
    disc(x,y,r,brass,"#665335",2)
    d.line((x-r/2,y+r/2,x+r/2,y-r/2),fill="#4b4435",width=2)


def letters(x,y,s,size,color=cream):
    font = ImageFont.truetype("DejaVuSansMono-Bold.ttf",size)
    d.text((x,y),s,fill=color,font=font,anchor="mm")


# Front elevations. Dial indices and selector legends are part of the same worn ink layer.
# Retain the master’s rolled edge, screw heads and enamel. Close the old
# switch slot with an adjacent strip of paint before lettering the hardware.
housing = Image.open(art/"speed-box.webp").convert("RGBA")
w,h = housing.size
housing.paste(housing.crop((w//12,int(.55*h),w-w//12,int(.73*h))),
              (w//12,int(.25*h)))
housing.resize((540,150),Image.Resampling.LANCZOS).save(art/"title-sign.webp",lossless=True)
im = housing.resize((480,288),Image.Resampling.LANCZOS)
d = ImageDraw.Draw(im)
for x,y,s in [(88,113,"1×"),(240,40,"4×"),(392,113,"10×")]:
    letters(x,y,s,43)
for angle in (-65,0,65):
    a=math.radians(angle)
    d.line([(240+r*math.sin(a),179-r*math.cos(a)) for r in (70,88)],fill=cream,width=5)
im.save(art/"speed-box.webp",lossless=True)
canvas(140,140)
disc(70,70,66,"#272725","#575342",4)
for angle in range(0,360,15):
    a=math.radians(angle)
    d.line([(70+r*math.sin(a),70-r*math.cos(a)) for r in (53,61)],fill="#6d6353",width=4)
disc(70,70,48,"#423c33","#171917",3)
d.polygon([(65,52),(75,52),(74,13),(70,8),(66,13)],fill=cream)
finish("knob",.48)

canvas(600,442)
rect((4,5,595,437),"#3a5042","#7e775a",5,13)
rect((11,12,588,430),None,"#849077",2,8)
rect((287,20,313,422),"#676958","#393d33",4)
for y in (34,406): screw(300,y,5)
finish("binder")
canvas(600,442)
for y in (90,218,348):
    # The two ends enter the rail and the punched leaf. Show the curved wire in plan.
    d.arc((271,y-12,329,y+12),170,367,fill="#63563c",width=9)
    d.arc((272,y-13,328,y+11),170,367,fill="#ccb478",width=5)
finish("binder-rings")

# Two poses of one stamp share its photographed timber and varnished knob.
# During the strike the die is flat on the sheet and the neck is occluded.
canvas(270,288)
side = Image.open(art/"press-side.webp").convert("RGB")
rect((5,88,264,199),"#976136","#65442d",3,9)
wood = side.crop((20,386,500,501)).resize((249,100))
im.paste(wood,(11,94))
disc(135,144,49,"#563a29")
cap = side.crop((182,23,341,182)).resize((94,94))
mask = Image.new("L",cap.size)
ImageDraw.Draw(mask).ellipse((0,0,93,93),fill=255)
im.paste(cap,(88,97),mask)
finish("press",.28)

for name,base,rule,seed in [("service-stock","#cbd2a0","#4d6542",0),
                            ("wear-stock","#e6b760","#855b28",1),
                            ("risk-stock","#e6afa0","#903e36",2)]:
    canvas(540,200)
    # Individually torn edges, screened rule and exposed paper fibres.
    pts=[(x,5+int(rng.integers(0,4))) for x in range(5,536,5)]
    pts += [(534,188),(526 if seed==2 else 534,194)]
    pts += [(x,194-int(rng.integers(0,4))) for x in range(525,4,-5)]
    d.polygon(pts,fill=base)
    rect((17,17,522,182),None,rule,3,1)
    if seed==2: rect((22,22,517,177),None,rule,2,1)
    if seed==1:
        for x in range(27,514,16): d.line((x,21,x+7,28), fill=rule,width=3)
    for _ in range(500):
        x=int(rng.integers(8,528)); y=int(rng.choice([rng.integers(9,21),rng.integers(180,192)]))
        d.line((x,y,x+int(rng.integers(1,6)),y+1),fill="#dccca6")
    finish(name,1.6)

for name,w,h,c,eye in [("standard",884,366,"#c18d4d",.094),
                        ("flatbed",1210,330,"#b9764d",.07),
                        ("reefer",1212,302,"#9b9b70",.077)]:
    canvas(w,h)
    x,y=round(w*eye),round(h*.51)
    start=x+30
    rect((x-29,y-23,start+20,y+23),c,"#766245",3,19)
    rect((start,6,w-6,h-6),c,"#715a3c",5,25)
    rect((start+10,16,w-16,h-16),None,"#875f3b",3,19)
    for xx in range(start+30,w-33,16):
        for yy in (20,h-20): d.line((xx,yy,xx+9,yy),fill="#e4c698",width=3)
    for yy in range(32,h-31,16):
        for xx in (start+14,w-20): d.line((xx,yy,xx,yy+9),fill="#e4c698",width=3)
    disc(x,y,10,(0,0,0,0))
    finish("tag-"+name,1.5)

# Keep the registered board and pressed-steel foreground from the painted master.
canvas(412,214)
rect((4,4,407,209),"#8b795c","#605442",5,12)
rect((17,19,394,194),"#393830","#ac9773",3,8)
rect((41,44,370,170),"#2f2e28","#645e4c",4,5)
for x in (28,384): screw(x,107,6)
finish("meter")

canvas(92,92)
disc(46,46,42,brass,"#6f5a3c",4)
disc(46,46,32,None,"#d2bb80",3)
disc(46,46,25,(0,0,0,0),"#8e7145",4)
finish("grommet")
canvas(140,105)
d.arc((4,4,135,100),12,346,fill="#716d5d",width=12)
d.arc((6,6,133,98),12,346,fill="#c0bba6",width=7)
d.arc((6,9,131,98),45,188,fill="#857e68",width=4)
finish("split-ring")

# Four flat timber rails meet at mitred end-grain seams.
canvas(144,144)
rect((0,0,143,143),"#816449",radius=0)
rect((26,26,117,117),(0,0,0,0),radius=0)
for x,y,dx,dy in [(0,0,26,26),(143,0,-26,26),(143,143,-26,-26),(0,143,26,-26)]:
    d.line((x,y,x+dx,y+dy),fill="#604c38",width=1)
for at in (4,20):
    rect((at,at,143-at,143-at),None,"#9d805f",1,0)
im.save(art/"survey-frame.png")
