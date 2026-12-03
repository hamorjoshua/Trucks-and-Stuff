// Sample registered landmarks in the element's own coordinate system. This
// keeps checks valid when a document, board or tag rotates on the desk.
export async function checkAssembly(page) {
  const faults = await page.evaluate(() => {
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
    const box = document.querySelector(".speed-box");
    const screws = [[3,4],[92,4],[3,86],[92,86]].map(([x,y])=>landmark(box,x,y,6,10));
    exclude("speed numerals against screw heads",textRects(box),screws);
    for (const el of document.querySelectorAll(".keytag")) {
      const labels = textRects(el);
      const eye = el.querySelector(".eyelet");
      exclude("tag print against eyelet, key or ring",labels,
        [eye,eye.querySelector(".ring"),eye.querySelector(".key")].map(rect));
      exclude("truck mark against live text",labels,[rect(el.querySelector(":scope > .ink-mark"))]);
      limit("tag contents inside stitching",[...labels,rect(el.querySelector(":scope > .ink-mark")),
        ...[...el.querySelectorAll(".service > *")].map(rect)],landmark(el,4,5,92,90));
      const i = [...el.parentNode.querySelectorAll(".keytag")].indexOf(el);
      const hook = el.parentNode.querySelectorAll(".wire-hook")[i];
      const rootX = parseFloat(hook.style.left),rootY = parseFloat(hook.style.top);
      if ((rootX-12)%24 || (rootY-12)%24) faults.push("hook misses board grid");
      const end = landmark(hook,91,79);
      const target = rect(eye);
      if (Math.hypot(end.left-(target.left+target.width/2),end.top-(target.top+target.height/2))>4)
        faults.push("hook tip misses eyelet");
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
    if (clip) exclude("spring clip against receipt heading",textRects(clip),[landmark(clip,28,16,45,16)]);
    const binder=document.querySelector(".binder");
    exclude("rings against manual text",textRects(binder),[landmark(binder,19,0,13,100)]);
    const leaf=binder.querySelector(".binder-leaf");
    if(leaf.scrollHeight>leaf.clientHeight+1) faults.push("manual text clipped");
    const clock=document.querySelector(".timeclock");
    limit("day type outside card slot",textRects(clock),rect(clock.querySelector(".slot")));
    exclude("clock lip against day imprint",textRects(clock),[landmark(clock,52,59,41,16)]);
    const board=document.querySelector(".board");
    exclude("board stencil over drilled field",textRects(board.querySelector("h2")),[rect(board.querySelector("peg-field"))]);
    return [...new Set(faults)];
  });
  if(faults.length) throw new Error("Assembly registration: "+faults.join(", "));
}
