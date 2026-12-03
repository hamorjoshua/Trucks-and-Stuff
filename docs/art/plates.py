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
    "press": (0, 251, 244, 500), "ledger-stock": (250, 250, 500, 500),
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
