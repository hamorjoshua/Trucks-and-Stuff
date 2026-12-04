"""Prepare source cutouts and desk stock (Pillow, NumPy, SciPy).

Desk stock brief: orthographic, directly overhead plan view, no perspective.
Sample unprinted paper and cloth at constant density for planar texturing.
Follow with orthographic.py for the final wall and desk assemblies.
"""
from pathlib import Path
from random import Random

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageOps
from scipy import ndimage as nd

sources = Path(__file__).resolve().parent / "masters"
dest = sources.parents[2] / "public/office"


def largest(mask):
    labels, count = nd.label(mask)
    return labels == np.bincount(labels.ravel())[1:].argmax() + 1


def finish(image, name):
    """Discard studio ground, contract the matte, and pull color from inside."""
    rgba = np.array(image.convert("RGBA"))
    mask = largest(rgba[:, :, 3] >= 150)
    distance = nd.distance_transform_edt(mask)
    alpha = np.clip(distance - .85, 0, 1) * 255
    interior = nd.distance_transform_edt(alpha >= 240) >= 3
    nearest = nd.distance_transform_edt(~interior, return_distances=False,
                                        return_indices=True)
    rgba[~interior, :3] = rgba[tuple(nearest[:, ~interior])][:, :3]
    rgba[:, :, 3] = alpha.astype("uint8")
    out = Image.fromarray(rgba)
    out = ImageOps.expand(out.crop(out.getbbox()), 3)
    out.save(dest / (name + ".webp"), lossless=True)
    return out


def white_ground(image):
    rgb = np.asarray(image.convert("RGB"))
    paint = nd.binary_fill_holes(largest(rgb.min(axis=2) < 216))
    result = image.convert("RGBA")
    result.putalpha(Image.fromarray(paint))
    return result


def atlas(name, boxes):
    image = Image.open(sources / (name + ".webp"))
    for prop, box in boxes.items():
        # Coordinates on the 500-unit art director's layout.
        region = tuple(round(v * image.width / 500) for v in box)
        part = image.crop(region)
        if prop == "key-stock":
            # Keep the brass grommet round when the stitched stock is sliced.
            finished = finish(part, prop)
            ring = finished.crop((6, 69, 69, 133))
            mask = Image.new("L", ring.size)
            pen = ImageDraw.Draw(mask)
            pen.ellipse((1, 1, 61, 62), fill=255)
            pen.ellipse((18, 18, 43, 43), fill=0)
            ring.putalpha(mask)
            finish(ring, "grommet")
            # Borrow the opposite stitched edge. Feather into the stock above,
            # below and to the right while preserving the rounded silhouette.
            patch = ImageOps.mirror(finished).crop((0, 56, 83, 147))
            yy, xx = np.indices((patch.height, patch.width))
            blend = np.minimum.reduce([yy, patch.height-1-yy, patch.width-1-xx])
            feather = Image.fromarray((np.clip(blend / 10, 0, 1)*255).astype("uint8"))
            finished.paste(patch, (0,56), feather)
            finished.save(dest / "key-stock.webp", lossless=True)
            continue
        if prop == "order-stock":
            # Cut through the painted dark centers of the tractor-feed holes.
            rgba = np.array(part)
            yy, xx = np.indices(rgba.shape[:2])
            margins = (xx < part.width * .095) | (xx > part.width * .905)
            grey = np.ptp(rgba[:, :, :3].astype(int), axis=2) < 28
            holes = margins & grey & (rgba[:, :, :3].max(axis=2) < 163)
            labels, count = nd.label(holes)
            for component in nd.find_objects(labels):
                if component is None:
                    continue
                sy, sx = component
                if 5 <= sx.stop - sx.start <= 15 and 5 <= sy.stop - sy.start <= 15:
                    rgba[sy, sx, 3][holes[sy, sx]] = 0
            part = Image.fromarray(rgba)
        finish(part, prop)


atlas("stock", {
    "key-stock": (0, 42, 169, 155), "order-stock": (169, 25, 332, 169),
    "meter": (332, 45, 500, 160),
    "tally": (168, 195, 333, 300), "label": (333, 205, 500, 295),
    "wire": (190, 330, 302, 497),
    "rules-spine": (303, 360, 500, 468),
})
atlas("fixtures", {
    "lever": (253, 0, 500, 249),
    "press-side": (0, 251, 244, 500),
})

hardware = Image.open(sources / "hardware.webp")
board = ImageEnhance.Color(hardware.crop((2, 3, 1252, 590))).enhance(.48)
board = ImageEnhance.Contrast(board).enhance(.83)
finish(board.convert("RGBA"), "hardboard")
freight = Image.open(sources / "freight.webp")
# Trace the undercarriages past the wheel contact points to lift the cast
# shadows and the white ground visible between wheels.
trucks = [
    ("standard", 0, 315, [(0,158),(30,158),(30,165),(49,163),(49,174),(58,173),(62,184),(69,191),(83,193),(94,190),(103,183),(108,174),(116,185),(128,185),(139,179),(146,166),(157,164),(157,172),(216,172),(220,184),(226,193),(235,197),(250,197),(259,192),(267,180),(274,190),(282,189),(294,179),(298,168),(315,164)]),
    ("flatbed", 319, 629, [(319,153),(349,153),(352,168),(361,167),(364,179),(373,187),(387,189),(399,185),(408,175),(415,182),(428,182),(439,176),(448,162),(488,162),(489,169),(536,170),(541,183),(550,193),(563,195),(574,190),(583,179),(589,188),(601,185),(611,175),(614,166),(629,163)]),
    ("refrigerated", 635, 942, [(635,156),(648,156),(649,169),(671,166),(673,176),(680,175),(687,189),(695,195),(708,195),(719,188),(725,178),(734,188),(746,188),(756,180),(762,170),(794,172),(795,170),(849,176),(853,187),(865,198),(878,199),(888,194),(898,181),(904,192),(916,190),(924,180),(928,169),(942,167)]),
]
for name, left, right, underside in trucks:
    region = freight.crop((left, 75, right, 283))
    mask = Image.new("L", region.size)
    ImageDraw.Draw(mask).polygon([(0,0), (right-left,0)] +
                                 [(x-left,y) for x,y in reversed(underside)], fill=255)
    region.paste("white", mask=ImageOps.invert(mask))
    finish(white_ground(region), "truck-" + name)

# The source card occupies x=170..256, y=18..171 within this crop.
clock = white_ground(freight.crop((949, 38, 1248, 307)))
card = clock.crop((171, 18, 255, 169))
finish(card, "time-card")
# Clone the green metal behind the card. The lower brass lip stays on the case.
clock.paste((0,0,0,0), (169,0,258,68))
rgba = np.array(clock)
for y in range(68,172):
    for x in range(169,258):
        sx = 166 - abs((x-167)%26-13)
        sy = y if y<147 else 124 + (y-147)%23
        rgba[y,x] = rgba[sy,sx]
clock = Image.fromarray(rgba)
finish(clock, "clock")

# Straight-on painted supplies on transparent ground.
atlas("dispatch-supplies", {
    "ignition-nickel": (40, 6, 205, 270), "ignition-brass": (272, 6, 455, 270),
    "bond": (257, 281, 500, 473),
})


def stock(source, name, color, contrast, reference):
    """Change the paper dye while retaining fibres, perforations and carbon edges."""
    image = Image.open(dest / (source + ".webp")).convert("RGBA")
    rgba = np.array(image)
    density = np.asarray(image.convert("L"), dtype=float) - reference
    rgb = color + contrast * density[:, :, None]
    if source == "order-stock":
        # Carbon copies below the top sheet retain their dark layered edges.
        yy = np.arange(image.height)[:, None]
        carbon = (yy > image.height * .90) & (density < -55)
        rgb[carbon] = rgba[carbon, :3]
    rgba[:, :, :3] = rgb.clip(0, 255).astype("uint8")
    Image.fromarray(rgba).save(dest / (name + ".webp"), lossless=True)


stock("order-stock", "carbon-blue", np.array([186, 217, 231]), .32, 218)
stock("order-stock", "carbon-pink", np.array([239, 209, 215]), .32, 218)
stock("order-stock", "order-stock", np.array([234, 209, 151]), .38, 218)
stock("bond", "site-letter", np.array([248, 239, 213]), .60, 236)
stock("bond", "tideway-letter", np.array([170, 213, 205]), .64, 236)
stock("tally", "till-strip", np.array([239, 241, 226]), .24, 207)

# Replicate the ledger's printed blue rules and red margin on fresh bond.
ledger = Image.open(dest / "bond.webp").convert("RGBA")
alpha = ledger.getchannel("A")
pen = ImageDraw.Draw(ledger, "RGBA")
for y in range(27, ledger.height, 24):
    pen.line((0, y, ledger.width, y), fill=(192, 210, 218, 255), width=1)
pen.line((43, 0, 43, ledger.height), fill=(216, 184, 187, 255), width=2)
ledger.putalpha(alpha)
finish(ledger, "ledger-stock")

# Register each rigid part on its own native canvas. Composites use the same
# coordinates for the back and foreground; only uniform scaling is allowed.
atlas("key-fobs", {
    "tag-standard": (0,0,389,180), "tag-flatbed": (0,187,500,341),
    "tag-reefer": (0,352,500,500),
})
atlas("office-shells", {
    "in-tray": (0,10,244,252), "clipboard-stock": (249,18,500,242),
    "binder": (0,277,251,475), "speed-box": (252,295,500,458),
})
# atlas coordinates are relative to width, including on landscape masters.
atlas("service-decals", {
    "service-stock": (95,0,405,63), "wear-stock": (95,63,405,126),
    "risk-stock": (95,126,405,187),
})
# Cut unused blank stock from between the two ends of the long decal master.
# Feather the join without resampling its type field, corners or printed rules.
for name in ("service-stock", "wear-stock", "risk-stock"):
    decal = Image.open(dest / (name + ".webp")).convert("RGBA")
    width = int(decal.height * 2.7)
    result = decal.crop((0, 0, width, decal.height))
    seam = width//2
    end = decal.crop((decal.width-width+seam,0,decal.width,decal.height))
    blend = np.broadcast_to(np.minimum(np.arange(end.width)*8,255),
                            (end.height,end.width)).astype("uint8")
    result.paste(end,(seam,0),Image.fromarray(blend))
    finish(result,name)


def front(name, output, coverage):
    image = Image.open(dest / (name + ".webp")).convert("RGBA")
    rgba = np.array(image)
    y, x = np.indices(rgba.shape[:2])
    keep = coverage(x/image.width, y/image.height, rgba[:,:,:3].astype(int))
    rgba[:,:,3][~keep] = 0
    Image.fromarray(rgba).save(dest / (output+".webp"), lossless=True)


front("in-tray","tray-lip",lambda x,y,rgb: y>.892)
def hardware_overlay(name, output, outline, units, repeats=(0,)):
    image = Image.open(dest/(name+".webp")).convert("RGBA")
    mask = Image.new("L", image.size)
    draw = ImageDraw.Draw(mask)
    for offset in repeats:
        draw.polygon([(round(x*image.width/units[0]), round((y+offset)*image.height/units[1]))
                      for x,y in outline],fill=255)
    image.putalpha(Image.fromarray(np.minimum(np.asarray(mask),np.asarray(image)[:,:,3])))
    image.save(dest/(output+".webp"),lossless=True)


hardware_overlay("clipboard-stock","spring-clip",
    [(115,113),(115,100),(119,88),(127,82),(148,77),(163,74),(166,46),
     (177,30),(183,12),(197,4),(217,3),(232,13),(243,35),(248,47),
     (249,72),(267,78),(284,80),(294,86),(299,98),(299,114)], (412,360))
hardware_overlay("binder","binder-rings",
    [(92,74),(94,69),(105,65),(120,62),(137,63),(147,66),(152,71),
     (152,78),(147,83),(140,85),(134,82),(135,77),(139,74),(129,71),
     (113,71),(106,74),(111,76),(112,82),(108,85),(99,83),(93,80)],
    (488,360),(0,102,211))
front("clock","slot-lip",lambda x,y,rgb: (x>.526)&(x<.922)&(y>.59)&(y<.755))

# The ring in the original freight sheet is a real split ring with an aperture.
ring = freight.crop((950,330,1253,634)).convert("RGBA")
rgb = np.asarray(ring)[:,:,:3]
ring.putalpha(Image.fromarray(largest(rgb.min(axis=2)<205)))
finish(ring,"split-ring")

# Several independent long torn profiles: each edge spans its whole sheet once.
for index in range(4):
    rng = Random(2080+index)
    width,height = 1536,384
    mask = Image.new("L",(width,height))
    def edge(length, base):
        value = 3.
        points = []
        for at in range(0,length+4,4):
            value = np.clip(.78*value + rng.uniform(-1.7,3),.5,7)
            points.append((at, base+int(value)))
        return points
    top = edge(width,0)
    bottom = [(x,height-1-y) for x,y in reversed(edge(width,0))]
    ImageDraw.Draw(mask).polygon(top+bottom,fill=255)
    mask.save(dest/f"tear-{index}.png", transparency=0)

# Tile physical paper grain at a fixed print density. Take the unprinted
# interior of each dyed sheet, keeping feed holes out of the paper itself.
for name in ("order-stock","carbon-blue","carbon-pink","bond","site-letter",
             "tideway-letter","till-strip"):
    source = Image.open(dest/(name+".webp")).convert("RGB")
    cx,cy = source.width//2,source.height//2
    sample = np.array(source.crop((cx-64,cy-64,cx+64,cy+64)),dtype=float)
    # Periodic-plus-smooth decomposition makes opposite edges meet without
    # mirroring the fibers into a conspicuous four-way reflection.
    seam = np.zeros_like(sample)
    seam[0] = sample[-1]-sample[0]
    seam[-1] = -seam[0]
    delta = sample[:,-1]-sample[:,0]
    seam[:,0] += delta
    seam[:,-1] -= delta
    freq = 2*np.cos(2*np.pi*np.arange(128)/128)
    divisor = freq[:,None]+freq[None,:]-4
    divisor[0,0] = 1
    smooth = np.fft.ifft2(np.fft.fft2(seam,axes=(0,1))/divisor[:,:,None],axes=(0,1)).real
    Image.fromarray((sample-smooth).clip(0,255).astype("uint8")).save(dest/(name+"-grain.png"))

# This exact 3x raster repeats every eight grid pitches. Drill the holes at
# fixed centers; shaded walls and cut rims share the board's light direction.
# Sample the original board's brown palette; continuous periodic noise supplies
# fiber and low-frequency density without duplicating holes or mirrored scars.
rng = np.random.default_rng(1954)
fine = rng.normal(size=(576,576))
coarse = nd.gaussian_filter(fine,5,mode="wrap")
fiber = nd.gaussian_filter(rng.normal(size=fine.shape),(1.4,.45),mode="wrap")
tone = fine*4 + coarse/coarse.std()*2.2 + fiber/fiber.std()*3.6
tile = Image.fromarray((np.array([152,124,100])+tone[:,:,None]).clip(0,255).astype("uint8"))
tile.save(dest/"board-fibre.png")
pixels = np.array(tile,dtype=float)
yy,xx = np.indices((576,576))
dx,dy = xx%72-36, yy%72-36
radius = np.hypot(dx,dy)
rim = np.clip(1-abs(radius-8.6)/1.9,0,1)
pixels += (rim*(10+5*(dx+dy)))[:,:,None]
aperture = np.clip(7.9-radius,0,1)[:,:,None]
pixels = pixels*(1-aperture) + np.array([52,38,29])*aperture
Image.fromarray(pixels.clip(0,255).astype("uint8")).save(dest/"peg-grid.png")

# Pull clean interior color into the cut edge of registered foreground pieces.
# Keep the full canvas so the lip, clasp and rings register with their backs.
for name in ("tray-lip","slot-lip","spring-clip","binder-rings"):
    rgba = np.array(Image.open(dest/(name+".webp")).convert("RGBA"))
    solid = rgba[:,:,3] >= 240
    interior = nd.distance_transform_edt(solid) >= 3
    nearest = nd.distance_transform_edt(~interior, return_distances=False, return_indices=True)
    rgba[~interior,:3] = rgba[tuple(nearest[:,~interior])][:,:3]
    Image.fromarray(rgba).save(dest/(name+".webp"), lossless=True)

# Flatten the two converging rails of the painted tray into plan. Keep its
# registered lip on exactly the same sampling grid as the floor.
for name in ("in-tray","tray-lip"):
    image = np.asarray(Image.open(dest/(name+".webp")).convert("RGBA"))
    h,w = image.shape[:2]
    yy,xx = np.indices((h,w),dtype=float)
    sy = np.interp(yy, [0,6,17,514,h-1], [0,6,77,514,h-1])
    left = 25 - np.minimum(sy,512)*.042
    right = w-24 + np.minimum(sy,512)*.040
    inside_l = 54 - sy*.033
    inside_r = w-53 + sy*.028
    sx = np.vstack([np.interp(xx[row], [0,5,19,w-20,w-6,w-1],
        [left[row,0]-5,left[row,0],inside_l[row,0],inside_r[row,0],right[row,0],right[row,0]+5])
        for row in range(h)])
    sampled=np.stack([nd.map_coordinates(image[:,:,i],[sy,sx],order=1,mode="constant") for i in range(4)],axis=-1)
    # Trim any side wall beyond the outer bevel.
    sampled[:,:8,3]=0
    sampled[:,-8:,3]=0
    # Pull clean enamel into the newly resampled matte at the edge.
    interior=nd.distance_transform_edt(sampled[:,:,3]>=240)>=3
    nearest=nd.distance_transform_edt(~interior,return_distances=False,return_indices=True)
    sampled[~interior,:3]=sampled[tuple(nearest[:,~interior])][:,:3]
    Image.fromarray(sampled).save(dest/(name+".webp"),lossless=True)
