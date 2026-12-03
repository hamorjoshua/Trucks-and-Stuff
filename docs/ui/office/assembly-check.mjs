// Sample registered landmarks in the element's own coordinate system. This
// keeps checks valid when a document, board or tag rotates on the desk.
import { readFile } from "node:fs/promises";
const zones = JSON.parse(await readFile(new URL("../../art/projection-zones.json",import.meta.url)));

export async function checkAssembly(page) {
  const faults = await page.evaluate(async (zones) => {
    const faults = [];
    const rect = node => node.getBoundingClientRect();
    const collides = (a,b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const within = (a,b,tolerance=1) => a.left >= b.left-tolerance && a.top >= b.top-tolerance &&
      a.right <= b.right+tolerance && a.bottom <= b.bottom+tolerance;
    function landmark(host,x,y,w=0,h=0) {
      const point = document.createElement("i");
      Object.assign(point.style, {position:"absolute",pointerEvents:"none",display:"block",margin:"0",padding:"0",
        border:"0",left:x+"%",top:y+"%",width:w+"%",height:h+"%",transform:"none"});
      host.append(point);
      const bounds = rect(point);
      point.remove();
      return bounds;
    }
    async function opacityAt(node) {
      const url = getComputedStyle(node).backgroundImage.match(/^url\("(.*)"\)$/)[1];
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img,0,0);
      const pixels = ctx.getImageData(0,0,img.width,img.height).data;
      const box = rect(node);
      return (x,y) => {
        const col = Math.floor((x-box.left)*img.width/box.width);
        const row = Math.floor((y-box.top)*img.height/box.height);
        return col<0 || col>=img.width || row<0 || row>=img.height ? 0 : pixels[4*(row*img.width+col)+3];
      };
    }
    function textRects(host) {
      const walker = document.createTreeWalker(host,NodeFilter.SHOW_TEXT);
      const lines = [];
      while (walker.nextNode()) {
        if (!walker.currentNode.textContent.trim()) continue;
        if (walker.currentNode.parentElement.closest(".digit-reel,.ink-mark")) continue;
        const range = new Range();
        range.selectNodeContents(walker.currentNode);
        lines.push(...range.getClientRects());
      }
      return lines;
    }
    function exclude(name,labels,hardware) {
      if (labels.some(label => hardware.some(part => collides(label,part)))) faults.push(name);
    }
    function limit(name,labels,area) {
      if (labels.some(label => !within(label,area))) faults.push(name);
    }
    for (const node of document.querySelectorAll("[data-plane], [data-plane] *")) {
      const style = getComputedStyle(node);
      const zone = node.closest("[data-plane]").dataset.plane;
      for (const pseudo of [null,"::before","::after"]) {
        const paint = pseudo ? getComputedStyle(node,pseudo) : style;
        if (pseudo && ["none","normal"].includes(paint.content)) continue;
        for (const layer of [paint.backgroundImage,paint.borderImageSource,paint.maskImage])
          for (const [,asset] of layer.matchAll(/office\/([\w-]+\.(?:webp|png))/g))
            if (!zones[zone].includes(asset)) faults.push(asset + " missing " + zone + " projection review");
      }
      if (style.perspective !== "none" || !new DOMMatrix(style.transform === "none" ? undefined : style.transform).is2D)
        faults.push("out-of-plane transform on " + node.className);
    }
    for (const selector of [".timeclock", ".speed-box", ".manual-latch", "h1"])
      if (!document.querySelector(".wall " + selector)) faults.push(selector + " outside wall");
    const box = document.querySelector(".speed-box");
    const selected = box.querySelector('[aria-pressed="true"]');
    const angle = {"1":-65,"4":0,"10":65}[box.dataset.rate];
    if (!selected || selected.dataset.action !== "speed-"+box.dataset.rate ||
        parseFloat(getComputedStyle(box.querySelector(".selector-knob")).rotate) !== angle)
      faults.push("pointer misses selected detent");
    const screws = [[3,4],[92,4],[3,86],[92,86]].map(([x,y])=>landmark(box,x,y,6,10));
    exclude("speed numerals against screw heads",textRects(box),screws);
    for (const el of document.querySelectorAll(".keytag")) {
      const labels = textRects(el);
      const eye = el.querySelector(".eyelet");
      const set = el.closest(".hang-set");
      const key = set.querySelector(".key");
      const near = set.querySelector(".near");
      const far = set.querySelector(".far");
      const hook = el.closest("peg-field").querySelectorAll(".wire-hook")[
        [...set.parentNode.querySelectorAll(".hang-set")].indexOf(set)];
      const mark = el.querySelector(":scope > .ink-mark");
      const printed = [...labels, rect(mark), ...[...el.querySelectorAll(".service > *")].map(rect)];
      exclude("key or ring across print", printed, [landmark(key,12,2,76,33), landmark(key,40,30,20,66), rect(near)]);
      exclude("truck mark against live text",labels,[rect(mark)]);
      limit("tag contents inside stitching",printed,landmark(el,600/el.offsetWidth,600/el.offsetHeight,100-1200/el.offsetWidth,100-1200/el.offsetHeight));
      const rootX = parseFloat(hook.style.left),rootY = parseFloat(hook.style.top);
      if ((rootX-12)%24 || (rootY-12)%24) faults.push("hook misses drilled hole");
      if (el.offsetHeight <= el.offsetWidth) faults.push("tag must hang vertically");
      const nearPath=near.querySelector("path");
      const farPath=far.querySelector("path");
      const at=(path, distance)=>path.getPointAtLength(distance).matrixTransform(path.getScreenCTM());
      const matches=(point,target)=>Math.hypot(point.x-target.left,point.y-target.top)<2;
      const bow=landmark(key,39/63*100,9/112*100), bore=landmark(eye,50,50);
      if(!matches(at(nearPath,0),bow) || !matches(at(farPath,farPath.getTotalLength()),bow))
        faults.push("wire ends miss key bow");
      if(!matches(at(nearPath,nearPath.getTotalLength()),bore) || !matches(at(farPath,0),bore))
        faults.push("wire ends miss tag eyelet");
      const total=nearPath.getTotalLength()+farPath.getTotalLength();
      if(Math.abs(total-2*Math.PI*23)>.25) faults.push("split ring circumference");
      const low=at(farPath,farPath.getTotalLength()/2);
      if(low.y-bow.top>4 || low.y-bore.top>4) faults.push("load above bottom of ring");
      const note=el.querySelector("p");
      if(note.textContent === "Equipment key" && textRects(note).length !== 1)
        faults.push("equipment label wraps");
      const [keyAlpha, tagAlpha] = await Promise.all([opacityAt(key),opacityAt(el)]);
      if(keyAlpha(low.x,low.y)>32 || tagAlpha(low.x,low.y)>32)
        faults.push("bottom wire hidden behind stock");
      const overlapX=rect(el).left+1.6, overlapY=rect(key).top+31;
      if(keyAlpha(overlapX,overlapY)<224 || tagAlpha(overlapX,overlapY)<224)
        faults.push("key bow no longer overlaps tag edge");
      const contact=landmark(hook,50,72);
      let seated=false;
      for(let distance=0; distance<nearPath.getTotalLength();distance++)
        if(matches(at(nearPath,distance),contact)) seated=true;
      if(!seated) faults.push("ring misses hook nose");
      const order=[far,key,el,near,hook].map(part=>Number(getComputedStyle(part).zIndex));
      if(order.some((z,i)=>i && z<=order[i-1])) faults.push("threading layer order");
      if(getComputedStyle(set).transformOrigin !== "36px 8px") faults.push("swing pivot misses hook");
    }
    for(const el of document.querySelectorAll(".board,.wall-map,.sheet,.binder,.tape,.orders,.clipboard,.form-tray,.ledger")){
      const expected=el.matches(".board,.wall-map") ? "wall" : "desk";
      if(el.closest("[data-plane]")?.dataset.plane!==expected) faults.push(el.className+" off its support");
    }
    for (const form of document.querySelectorAll(".sheet,.bill,.receipt,.away-stack")) {
      const lines = textRects(form);
      const holes = [];
      for (let y=9;y<form.offsetHeight-5;y+=16)
        for (const x of [8,form.offsetWidth-8]) holes.push(landmark(form,(x-2.5)*100/form.offsetWidth,
          (y-2.5)*100/form.offsetHeight,5*100/form.offsetWidth,5*100/form.offsetHeight));
      exclude("printed text against feed holes",lines,holes);
    }
    const tray=document.querySelector(".orders,.form-tray");
    const form=tray.querySelector(".bill");
    const lip=landmark(tray,0,89.2,100,10.8);
    exclude("tray lip against form contents",[...textRects(form),...Array.from(form.querySelectorAll("button"),rect)], [lip]);
    if (form.scrollHeight>form.clientHeight+1) faults.push("order form content clipped");
    limit("IN imprint outside brass insert",textRects(tray.querySelector(".in-plate")),landmark(tray,38,91.7,23,5.6));
    const clip=document.querySelector(".clipboard");
    if (clip) exclude("IN brass plate against clipboard spring", [landmark(tray,37,91,26,7)], [landmark(clip,27,0,46,32)]);
    if (clip) exclude("spring clip against receipt heading",textRects(clip),[landmark(clip,28,16,45,16)]);
    const binder=document.querySelector(".binder");
    exclude("rings against manual text",textRects(binder),[20.4,49.3,78.7].map(y=>landmark(binder,45,y-3,10,4)));
    const leaf=binder.querySelector(".binder-leaf");
    if(leaf.scrollHeight>leaf.clientHeight+1) faults.push("manual text clipped");
    const clock=document.querySelector(".timeclock");
    limit("day type outside card slot",textRects(clock),rect(clock.querySelector(".slot")));
    exclude("clock lip against day imprint",textRects(clock),[landmark(clock,49,44.6,41,6.6)]);
    const slotFront=landmark(clock,49,158/354*100,41,23/354*100);
    if(!collides(rect(clock.querySelector(".slot")),slotFront) ||
       rect(clock.querySelector(".card")).bottom<=slotFront.bottom)
      faults.push("card does not enter receiver behind its front lip");
    const board=document.querySelector(".board");
    exclude("board stencil over drilled field",textRects(board.querySelector("h2")),[rect(board.querySelector("peg-field"))]);
    return [...new Set(faults)];
  }, zones);
  if(faults.length) throw new Error("Assembly registration: "+faults.join(", "));
}
