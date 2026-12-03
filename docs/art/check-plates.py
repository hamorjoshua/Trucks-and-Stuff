"""Audit all office WebP cutouts, composite at review size, and fail on defects."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd

root = Path(__file__).resolve().parents[2]
# Desk is a deliberately seamless substrate. All remaining WebPs are cutouts.
plates = sorted(p for p in (root / "public/office").glob("*.webp") if p.stem != "desk")
width, height, columns = 400, 164, 3
rows = (len(plates) + columns - 1) // columns
sheet = Image.new("RGB", (columns * width, rows * height), "#ddd6c7")
draw = ImageDraw.Draw(sheet)
font = ImageFont.load_default(size=16)
errors = []
for i, path in enumerate(plates):
    plate = Image.open(path).convert("RGBA")
    rgba = np.asarray(plate)
    alpha = rgba[:, :, 3]
    flags = []
    border = np.concatenate((alpha[0], alpha[-1], alpha[:, 0], alpha[:, -1]))
    if np.any(border >= 240):
        flags.append("opaque border")
    # A solid studio rectangle can also sit just inside transparent padding.
    bounds = plate.getbbox()
    if not bounds:
        flags.append("empty plate")
    else:
        # Look for a connected pale/dark matte just inside the silhouette.
        # Compare local edge luminance to the closest three-pixel-deep paint.
        luminance = np.asarray(plate.convert("L"), dtype=float)
        solid = alpha >= 240
        inside = nd.distance_transform_edt(solid) >= 3
        nearest = nd.distance_transform_edt(~inside, return_distances=False,
                                            return_indices=True)
        delta = luminance - luminance[tuple(nearest)]
        edge = (alpha >= 12) & ~inside
        for name, fringe in [("light", (luminance > 206) & (delta > 48)),
                             ("dark", (luminance < 52) & (delta < -48))]:
            labels, count = nd.label(edge & fringe, np.ones((3, 3)))
            if count and np.bincount(labels.ravel())[1:].max() >= 10:
                flags.append(name + " fringe")
        x0, y0, x1, y1 = bounds
        rim = np.concatenate((rgba[y0, x0:x1], rgba[y1-1, x0:x1],
                              rgba[y0:y1, x0], rgba[y0:y1, x1-1]))
        opaque = rim[:, 3] >= 230
        if opaque.mean() > .94 and np.ptp(rim[opaque, :3].astype(int), axis=0).max() < 18:
            flags.append("uniform rectangular backing")
    x, y = i % columns * width, i // columns * height
    draw.text((x+8, y+4), path.stem, fill="#302c24", font=font)
    if flags:
        errors.append(f"{path.name}: {', '.join(flags)}")
        draw.text((x+140, y+4), ", ".join(flags), fill="#9a2015", font=font)
    plate.thumbnail((width//2-18, height-38), Image.Resampling.LANCZOS)
    for side, color in enumerate(("#202624", "#faf5e8")):
        block = Image.new("RGBA", (width//2-2, height-28), color)
        block.alpha_composite(plate, ((block.width-plate.width)//2, (block.height-plate.height)//2))
        sheet.paste(block.convert("RGB"), (x+side*width//2, y+26))

sheet.save(root / "docs/ui/office/round5-cutouts.png", optimize=True)
print(f"Checked {len(plates)} painted plates")
if errors:
    raise SystemExit("\n".join(errors))
