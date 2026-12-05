"""Check and photograph the review compositions with Python Playwright and Chromium."""
import argparse
import os
import subprocess
from functools import cache
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

OUT = Path(__file__).with_name("captures")
SCENES = ("map", "contract", "fleet", "ledger", "controls")
WIDTH, HEIGHT = 390, 844


@cache
def posting():
    repo = Path(__file__).resolve().parents[3]
    command = "import {tendedPosting} from './docs/design/dispatch/posting.js'; console.log(JSON.stringify(tendedPosting()))"
    return subprocess.check_output(["node", "--input-type=module", "-e", command], cwd=repo, text=True).strip()


def open_scene(page, url, scene):
    # Each isolated browser context gets a real save in the production format.
    # Only the non-playable control sheet uses the specimen entry point.
    if scene == "controls":
        page.goto(url.rstrip("/") + "/docs/design/dispatch/#controls")
    else:
        page.add_init_script("const seed = " + posting() + "; seed.savedAt = Date.now();"
                             "localStorage.setItem('trucks-and-stuff-v1', JSON.stringify(seed));")
        page.goto(url.rstrip("/") + "/#" + scene)
        if scene == "map":
            # The bypass can reduce the shortage while the depot road is closed.
            expect(page.locator('.road-hit[aria-pressed="true"]')).to_have_attribute("data-key", "cedar-lakeside")
    page.locator("main").wait_for()
    page.evaluate("document.fonts.ready")
    page.evaluate("Promise.all([...document.images].map(i => i.decode()))")


def sign(page):
    page.get_by_role("button", name="Accept", exact=True).tap()
    expect(page.locator(".impression")).to_contain_text("Accepted")
    expect(page.locator(".cash")).to_contain_text("$2,532")
    expect(page.locator(".filed")).to_contain_text("opens Day 31")


BOUNDS = """() => {
  const issues = [];
  const root = document.documentElement;
  if(root.scrollWidth !== innerWidth || root.scrollHeight !== innerHeight)
    issues.push(['document',root.scrollWidth,root.scrollHeight]);
  for (const node of document.querySelectorAll('main,.roster,.letter')) {
    if (node.scrollHeight > node.clientHeight+1 || node.scrollWidth > node.clientWidth+1)
      issues.push(['scroll',node.className,node.scrollHeight,node.clientHeight]);
  }
  for(const el of document.querySelectorAll('button')) {
    if(!el.checkVisibility()) continue;
    const r = el.getBoundingClientRect();
    if(r.width<43.99||r.height<43.99||r.x<-.5||r.right>innerWidth+.5||
        r.top<-.5||r.bottom>innerHeight+.5) issues.push([el.textContent,r.toJSON()]);
  }
  for(const el of document.querySelectorAll('.road-hit'))
    if(getComputedStyle(el).strokeWidth!=='44px') issues.push(['road target',el.dataset.key]);
  return issues;
}"""


def contrast(page):
    # Read the actual inks and stocks after the stylesheets and fonts have loaded.
    ratio = page.evaluate("""() => {
      const rgb = c => c.match(/[0-9.]+/g).slice(0,3).map(x=>Number(x)/255);
      const light = c => rgb(c).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
        .reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
      const sheet = getComputedStyle(document.documentElement);
      const color = (name) => {
        const el=document.createElement('span');
        el.style.color=sheet.getPropertyValue(name); document.body.append(el);
        const result=getComputedStyle(el).color;el.remove();return result;
      };
      const pairs=[['--ink','--paper'],['--ivory','--navy'],['--ink','--brass'],
        ['--ivory','--red'],['--red','--ivory'],['--green','--ivory']];
      const inks=pairs.map(([fg,bg])=>[color(fg),color(bg)]);
      for(const el of document.querySelectorAll('.wear,.control:disabled,.place b')) {
        const style=getComputedStyle(el);
        inks.push([style.color,style.backgroundColor==='rgba(0, 0, 0, 0)'?color('--paper'):style.backgroundColor]);
      }
      return Math.min(...inks.map(([f,b])=>{const [lo,hi]=[light(f),light(b)].sort((a,b)=>a-b);
        return (hi+.05)/(lo+.05)}));
    }""")
    assert ratio >= 4.5, ratio
    return ratio


def photograph(browser, url):
    OUT.mkdir(exist_ok=True)
    for scale in (1, 3):
        for scene in SCENES:
            page = browser.new_page(viewport={"width": WIDTH, "height": HEIGHT},
                                    device_scale_factor=scale, has_touch=True, reduced_motion="reduce")
            open_scene(page, url, scene)
            if scene == "contract":
                sign(page)
            for width in range(360, 431) if scale == 1 else (WIDTH,):
                page.set_viewport_size({"width": width, "height": HEIGHT})
                issues = page.evaluate(BOUNDS)
                assert not issues, (scene, width, issues)
            page.set_viewport_size({"width": WIDTH, "height": HEIGHT})
            if scene == "fleet":
                expect(page.locator(".roster-row")).to_have_count(9)
            page.screenshot(path=OUT / f"{scene}@{scale}x.png", full_page=True)
            print(scene, scale, page.evaluate("document.documentElement.scrollHeight"),
                  f"minimum tested contrast {contrast(page):.2f}:1", flush=True)
            if scene == "map" and scale == 1:
                page.locator('[data-act="allocate"]').first.tap()
                page.locator('[data-act="choices"]').tap()
                page.locator('dialog [data-act="transfer"]').first.tap()
                page.screenshot(path=OUT / 'lane-load.png')
            page.close()


def gestures(browser, url):
    page = browser.new_page(viewport={"width": WIDTH, "height": HEIGHT}, has_touch=True,
                            reduced_motion="reduce")
    open_scene(page, url, "map")
    page.get_by_role("button", name="Close panel").tap()
    assert not page.locator(".lane-paper").count()
    loc = page.locator('.road-hit[data-key="cedar-lakeside"]')
    point = loc.evaluate("""e => { const p=e.getPointAtLength(.52*e.getTotalLength()).matrixTransform(e.getScreenCTM());
                              return [p.x,p.y] }""")
    page.touchscreen.tap(*point)
    expect(page.locator(".lane-paper h2")).to_contain_text("Cedar Farms")
    page.get_by_role("button", name="Options", exact=True).tap()
    page.locator('dialog [data-act="allocate"][data-key="9"]').tap()
    expect(page.locator('[data-act="figure"][data-key="Short"]')).to_contain_text("12 short")
    page.get_by_role("button", name="Fleet", exact=True).tap()
    truck = page.locator('.roster-row[data-key="9"]')
    expect(truck).to_contain_text("Cedar → Lakeside")
    truck.tap()
    page.locator('dialog [data-act="move"][data-key="idle"]').tap()
    expect(truck).to_contain_text("Idle reserve")
    page.get_by_role("button", name="Workshop", exact=True).tap()
    page.locator('dialog [data-act="repair"][data-key="9"]').tap()
    expect(truck).to_contain_text("In shop")
    expect(page.locator(".cash")).to_contain_text("$5,832")
    page.get_by_role("button", name="Purchases", exact=True).tap()
    page.locator('dialog [data-act="order"][data-key="standard"]').tap()
    expect(page.locator(".roster-row")).to_have_count(10)
    expect(page.locator(".cash")).to_contain_text("$3,382")
    page.close()


def motion(browser, url, rate, reduced):
    page = browser.new_page(viewport={"width": WIDTH, "height": HEIGHT}, has_touch=True,
                            reduced_motion="reduce" if reduced else "no-preference")
    page.clock.install()
    open_scene(page, url, "map")
    page.get_by_role("button", name=f"Run at {rate}×").tap()
    def position():
        return page.locator(".moving-lorry").first.evaluate("e=>[e.getCTM().e,e.getCTM().f]")
    before = position()
    sample_ms = 400
    page.clock.run_for(sample_ms)
    assert (before != position()) == (not reduced), (rate, reduced)
    page.clock.run_for(18000 // rate - sample_ms + 100)
    expect(page.locator(".day")).to_contain_text("31")
    page.get_by_role("button", name="Pause", exact=True).tap()
    before = position()
    page.clock.run_for(300)
    assert before == position()
    page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://localhost:3000")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"))
        gestures(browser, args.url)
        for rate in (1, 10):
            for reduced in (False, True):
                motion(browser, args.url, rate, reduced)
        photograph(browser, args.url)
        browser.close()
