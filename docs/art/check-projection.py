"""Compare visible planes against the reviewed orthographic plate inventory.

Straight-sided parts are measured at multiple scanlines. Contour references
also cover intentional curves, interruptions, inner faces and composite parts.
"""
from pathlib import Path
import json
import math
import sys

# Source-space tolerances allow ragged stock and antialiasing at cut edges.

import numpy as np
from PIL import Image
from scipy import ndimage as nd

here = Path(__file__).resolve().parent
assets = here.parents[1] / "public/office"
zones = json.loads((here/"projection-zones.json").read_text())
names = sorted(set(zones["wall"] + zones["desk"]))
cell = 96
columns = 6
reference = here / "orthographic-faces.png"


def face(im):
    # Neutral background distinguishes a cut edge from a change in the paint.
    background = Image.new("RGBA", im.size, "#898989")
    background.alpha_composite(im.convert("RGBA"))
    return background.convert("L").resize((cell,cell),Image.Resampling.LANCZOS)


def unexpected_face(current, approved):
    # Extra side faces introduce boundaries absent on the reviewed plane.
    def edges(tile):
        smoothed = nd.gaussian_filter(np.asarray(tile, dtype=float), .8)
        return np.hypot(nd.sobel(smoothed,axis=0),nd.sobel(smoothed,axis=1))
    new = (edges(current)>42) & ~nd.binary_dilation(edges(approved)>28, iterations=2)
    labels,count = nd.label(new,np.ones((3,3)))
    return count and max(np.bincount(labels.ravel())[1:]) >= 13


def parallel(mask, low, high):
    # Fit the two opposing edges independently, ignoring rounded corners.
    rows = np.arange(round(low*len(mask)),round(high*len(mask)))
    spans = [np.flatnonzero(mask[y]) for y in rows]
    if any(len(span)<2 for span in spans):
        return False
    angles = [math.atan(np.polyfit(rows,[span[end] for span in spans],1)[0])
              for end in (0,-1)]
    return abs(math.degrees(angles[1]-angles[0])) < 1.2


faces = {name:Image.open(assets/name).convert("RGBA") for name in names}
if sys.argv[1:] == ["--write-reviewed-reference"]:
    atlas = Image.new("L",(columns*cell,math.ceil(len(names)/columns)*cell))
    for i,name in enumerate(names):
        atlas.paste(face(faces[name]),(i%columns*cell,i//columns*cell))
    atlas.save(reference)
    sys.exit()

atlas = Image.open(reference)
failures = []
rectangles = {"in-tray","clipboard-stock","binder","speed-box","meter","time-card",
              "title-sign","tray-lip","slot-lip","press","service-stock",
              "wear-stock","risk-stock","hanging-standard","hanging-flatbed","hanging-reefer"}
for i,name in enumerate(names):
    im = faces[name]
    x,y = i%columns*cell,i//columns*cell
    if unexpected_face(face(im),atlas.crop((x,y,x+cell,y+cell))):
        failures.append(name + " has an unregistered face boundary")
    stem = Path(name).stem
    if stem in rectangles:
        mask = np.asarray(im.getchannel("A"))>160
        yy,xx = np.nonzero(mask)
        mask = mask[yy.min():yy.max()+1,xx.min():xx.max()+1]
        if not parallel(mask,.23,.77) or not parallel(mask.T,.25,.75):
            failures.append(name + " has converging perimeter edges")
    if stem=="clock":
        # The feet and crown protrude beyond the vertical sides of this casting.
        mask=np.asarray(im.getchannel("A"))>160
        if not parallel(mask,.40,.73): failures.append("clock case sides converge")
    if stem=="in-tray":
        # Independently follow the dark enamel seam between rim and floor.
        rgb = np.asarray(im)[:,:,:3].astype(float)
        seam = (rgb[:,:,1]<56) & (rgb[:,:,0]<49) & (rgb[:,:,2]<50)
        if not parallel(seam,.22,.78) or not parallel(seam.T,.22,.78):
            failures.append(name + " has converging inner walls")

print(f"{len(names)} distinct plates across wall and desk. Failing plates: "
      + (", ".join(failures) if failures else "none"))
sys.exit(bool(failures))
