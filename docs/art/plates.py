"""Prepare office cutouts. Requires Pillow, NumPy and SciPy."""
from pathlib import Path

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
    "meter": (332, 45, 500, 160), "service-stock": (0, 190, 168, 316),
    "tally": (168, 195, 333, 300), "label": (333, 205, 500, 295),
    "speed-box": (0, 345, 175, 483), "wire": (190, 330, 302, 497),
    "rules-spine": (303, 360, 500, 468),
})
atlas("fixtures", {
    "clipboard-stock": (0, 0, 248, 249), "lever": (253, 0, 500, 249),
    "press": (0, 251, 244, 500),
})

hardware = Image.open(sources / "hardware.webp")
board = ImageEnhance.Color(hardware.crop((2, 3, 1252, 590))).enhance(.48)
board = ImageEnhance.Contrast(board).enhance(.83)
finish(board.convert("RGBA"), "hardboard")
binder = hardware.crop((0, 611, 1254, 1254)).convert("RGBA")
rgb = np.asarray(binder)[:, :, :3].astype(int)
# The studio shadow is neutral gray. The cloth and brass cover are warm.
cover = nd.binary_fill_holes(largest((rgb.max(axis=2) - rgb.min(axis=2)) > 27))
binder.putalpha(Image.fromarray(cover))
finish(binder, "binder")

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
clock.paste(clock.crop((132,68,167,105)).resize((89,104)), (169,68))
finish(clock, "clock")

# Straight-on painted supplies on transparent ground.
atlas("dispatch-supplies", {
    "ignition-nickel": (40, 6, 205, 270), "ignition-brass": (272, 6, 455, 270),
    "in-tray": (0, 280, 256, 479), "bond": (257, 281, 500, 473),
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

# Regrade the manual's top page in place, retaining ring contact shadows and tabs.
book = Image.open(dest / "binder.webp").convert("RGBA")
rgba = np.array(book)
luma = np.asarray(book.convert("L"), dtype=float)
yy, xx = np.indices(luma.shape)
page = ((xx > book.width*.222) & (xx < book.width*.936) &
        (yy > book.height*.035) & (yy < book.height*.917))
weight = (page * np.clip((luma - 140)/55, 0, 1))[:, :, None]
bond = np.array([248, 248, 243]) + (luma[:, :, None]-224)*.55
rgba[:, :, :3] = np.clip(rgba[:, :, :3]*(1-weight) + bond*weight, 0, 255)
Image.fromarray(rgba).save(dest / "binder.webp", lossless=True)
