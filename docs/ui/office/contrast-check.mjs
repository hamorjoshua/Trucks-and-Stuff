// Compare the ink color with the actual paper underneath the painted glyphs.
// axe cannot resolve luminance through the specimen's raster backgrounds.
import { reviewSave } from "../review-save.mjs";
import { chromium } from "playwright-core";
const browser = await chromium.launch({
  executablePath:process.env.CHROMIUM ?? "/usr/bin/chromium", args:["--no-sandbox"],
});
try {
  const review = process.env.COMPOSITION_URL;
  const names = review ? ['map','route','contracts','fleet','controls'] : process.env.LIVE_URL ? ["Network","Fleet","Contracts","Logbook","Rules"] : ["specimen","motion"];
  for (const name of names) {
    const page = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
    if (review) {
      const query = name === 'route' ? '?sheet=route' : '?view='+name;
      await page.goto(review+query);
      await page.waitForSelector('main');
      if (name === 'contracts') {
        await page.getByRole('button',{name:'Accept agreement'}).click();
        await page.locator('.striking').evaluate(el=>el.getAnimations({subtree:true}).forEach(a=>a.finish()));
      }
    } else if (process.env.LIVE_URL) {
      await page.addInitScript(state => localStorage.setItem('trucks-and-stuff-v1',JSON.stringify({...state,speed:0,savedAt:Date.now()})),reviewSave(30));
      await page.goto(process.env.LIVE_URL);
      await page.getByRole('button',{name,exact:true}).click();
      await page.addStyleTag({content:'* {content-visibility:visible!important}'});
      if (name === 'Rules') await page.evaluate(() => document.querySelector('dialog').scrollTop=0);
    } else {
      await page.goto((process.env.OFFICE_URL ?? "http://localhost:3194")+"/docs/ui/office/"+name+".html");
    }
    await page.evaluate(()=>document.fonts.ready);
    const ink = await page.screenshot({fullPage:true});
    await page.addStyleTag({content:"* { -webkit-text-fill-color: transparent !important; text-shadow: none !important; }"});
    const bare = await page.screenshot({fullPage:true});
    const {failures,count} = await page.evaluate(async ([shown,hidden])=>{
      async function pixels(data) {
        const img=new Image();
        img.src="data:image/png;base64,"+data;
        await img.decode();
        const canvas=document.createElement("canvas");
        canvas.width=img.width; canvas.height=img.height;
        const ctx=canvas.getContext("2d");
        ctx.drawImage(img,0,0);
        return ctx.getImageData(0,0,img.width,img.height);
      }
      const [print,paper]=await Promise.all([pixels(shown),pixels(hidden)]);
      function luminance(rgb) {
        const linear=rgb.map(v=>v<=10.31475?v/3294.6:((v/255+.055)/1.055)**2.4);
        return .2126*linear[0]+.7152*linear[1]+.0722*linear[2];
      }
      const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
      const failures=[];
      let count=0;
      const drawer = document.querySelector('.file-drawer');
      const drawerBox = drawer?.getBoundingClientRect();
      while(walker.nextNode()) {
        const node=walker.currentNode, label=node.textContent.trim();
        if (document.querySelector('dialog[open]') && !node.parentElement.closest('dialog')) continue;
        if(!label || node.parentElement.closest("script,style,svg")) continue;
        const style=getComputedStyle(node.parentElement);
        const rgb=style.color.match(/[\d.]+/g).slice(0,3).map(Number);
        const foreground=luminance(rgb);
        const large=parseFloat(style.fontSize)>=(parseInt(style.fontWeight)>=700?18.66:24);
        const range=new Range(); range.selectNodeContents(node);
        for (const rect of range.getClientRects()) {
          // A rolling drum has two painted digits, but only its window is visible.
          const clip = node.parentElement.closest('.digit-window')?.getBoundingClientRect();
          if (clip && (rect.bottom <= clip.top || rect.top >= clip.bottom)) continue;
          const ratios=[];
          for(let y=Math.max(0,Math.floor(Math.max(rect.top,clip?.top ?? 0)));y<Math.min(paper.height,Math.ceil(Math.min(rect.bottom,clip?.bottom ?? Infinity)));y++)
            for(let x=Math.max(0,Math.floor(rect.left));x<Math.min(paper.width,Math.ceil(rect.right));x++){
              if (!drawer?.contains(node) && drawerBox && x >= drawerBox.left && x < drawerBox.right && y >= drawerBox.top && y < drawerBox.bottom) continue;
              const i=4*(y*paper.width+x);
              const bg=Array.from(paper.data.subarray(i,i+3));
              if(!bg.some((v,k)=>Math.abs(v-print.data[i+k])>20))continue;
              const back=luminance(bg);
              ratios.push((Math.max(foreground,back)+.05)/(Math.min(foreground,back)+.05));
            }
          if(!ratios.length) continue;
          count++;
          ratios.sort((a,b)=>a-b);
          const contrast=ratios[Math.floor(ratios.length*.05)];
          if(contrast<(large?3:4.5)) failures.push(label+" ("+contrast.toFixed(2)+")");
        }
      }
      return {failures,count};
    },[ink.toString("base64"),bare.toString("base64")]);
    console.log(name,count,"visible text runs sampled");
    if(failures.length) throw Error(failures.join(", "));
    await page.close();
  }
} finally { await browser.close(); }
