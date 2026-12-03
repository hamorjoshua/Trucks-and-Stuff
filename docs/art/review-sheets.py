"""Pair captures from the actual 3x phone layout with their registered cutouts."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[2]
review = root / "docs/ui/office"
art = root / "public/office"
assemblies = [
    ("Clock and moving card", "clock", ["clock","time-card","slot-lip"]),
    ("Rotary selector", "speed", ["speed-box","knob"]),
    ("Board and fleet keys", "board", ["tag-standard","tag-flatbed","tag-reefer","grommet","split-ring","ignition-nickel","ignition-brass"]),
    ("Service stickers", "stickers", ["service-stock","wear-stock","risk-stock"]),
    ("IN tray and carbon form", "order-form", ["in-tray","tray-lip","carbon-blue","press"]),
    ("Clipboard and filed copy", "clipboard", ["clipboard-stock","spring-clip","carbon-pink"]),
    ("Manual and bond leaf", "binder", ["binder","bond","binder-rings"]),
    ("Tally strip", "tally", ["till-strip"]),
    ("Hanging manual", "rules", ["rules-spine"]),
    ("Eyelet and split ring", "hook-eyelet", ["grommet","split-ring"]),
    ("Key and ring", "key-ring", ["ignition-nickel","split-ring"]),
    ("Mileage counter", "odometer", ["meter"]),
    ("Stamp block and grip", "stamp", ["press"]),
]
font = ImageFont.truetype("DejaVuSans.ttf",23)
small = ImageFont.truetype("DejaVuSans.ttf",17)
sheet = Image.new("RGB",(1080,84+len(assemblies)*244),"#eae7de")
draw = ImageDraw.Draw(sheet)
draw.text((20,12),"Dispatch office  /  assembled objects and source plates",font=font,fill="#262b25")
draw.text((20,49),"390 px phone composition",font=small,fill="#4e554a")
draw.text((564,49),"Isolated parts",font=small,fill="#4e554a")
for i,(label,name,parts) in enumerate(assemblies):
    y = 84+i*244
    draw.line((20,y,1060,y),fill="#a39d8d")
    draw.text((20,y+6),label,font=small,fill="#262b25")
    shot = Image.open(review/f"round6-{name}-3x.png").convert("RGB")
    shot.thumbnail((516,203),Image.Resampling.LANCZOS)
    sheet.paste(shot,(20,y+33))
    columns = min(4,len(parts))
    rows = (len(parts)+columns-1)//columns
    for k,prop in enumerate(parts):
        boxW,boxH=480//columns,196//rows
        x=564+(k%columns)*boxW
        top=y+32+(k//columns)*boxH
        im=Image.open(art/(prop+".webp")).convert("RGBA")
        im=im.crop(im.getbbox())
        im.thumbnail((boxW-8,boxH-9),Image.Resampling.LANCZOS)
        sheet.paste(im,(x+(boxW-im.width)//2,top+(boxH-im.height)//2),im)
sheet.save(review/"round6-assemblies.webp",quality=92,method=6)
