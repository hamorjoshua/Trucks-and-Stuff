"""Run against a local build with Python Playwright and Chromium installed."""
import os
import re

from playwright.sync_api import expect, sync_playwright


def check(browser, url):
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    page.clock.install(time=1_800_000_000_000)
    page.clock.pause_at(1_800_000_001_000)
    page.goto(url)
    page.locator(".station").first.wait_for()

    def click(action, key=None):
        selector = f'[data-act="{action}"]'
        if key is not None:
            selector += f'[data-key="{key}"]'
        page.locator(selector + ":visible").first.click()

    def saved():
        return page.evaluate('JSON.parse(localStorage.getItem("trucks-and-stuff-v1"))')

    initial = saved()
    click("speed", 4)
    click("planner")
    click("choose-unit", 9)
    click("plan-town", "northmarket")
    click("plan-move", "crossroads-northmarket-food")
    expect(page.locator(".panel-status")).to_contain_text("Staged")
    expect(page.locator('.station[data-key="northmarket"] .draft-delta')).to_have_text("food 12 → 14")
    expect(page.locator('[data-act="plan-page"][data-key="routes"]')).to_have_attribute("aria-pressed", "true")
    page.mouse.click(100, 180)
    expect(page.locator('[data-act="file"]')).to_be_enabled()
    page.keyboard.press("Escape")
    expect(page.locator("#panel-title")).to_have_text("Discard staged changes?")
    click("plan-back")
    click("close")
    click("discard-plan")
    assert saved()["speed"] == 4
    assert saved()["lanes"] == initial["lanes"]

    click("board")
    click("focus-gap")
    click("drawer", "half")
    assign = page.locator('.lane-paper [data-act="allocate"]')
    assign.dispatch_event("pointerdown")
    # Cross midnight while the finger is down, including the animation-frame redraw.
    page.clock.fast_forward(4500)
    expect(assign).to_have_count(1)
    assign.evaluate("el => el.click()")
    expect(page.locator("#notice")).to_contain_text("forecast changed")
    assert saved()["day"] == initial["day"] + 1
    assert saved()["lanes"] == initial["lanes"]
    click("speed", 0)
    click("tab", "fleet")
    click("workshop")
    balance = saved()["cash"]
    click("repair", 1)
    expect(page.locator("#panel-title")).to_have_text("Confirm spending")
    assert saved()["cash"] == balance
    click("cancel-spend")
    expect(page.locator("#panel-title")).to_have_text("Workshop")
    for unit in [1, 2]:
        click("repair", unit)
        click("confirm-spend")
        expect(page.locator("#panel-title")).to_have_text("Workshop")
        assert saved()["fleet"][unit - 1]["shopDays"] == 1
        assert saved()["cash"] == balance - unit * 900
    page.close()


def check_drag(browser, url):
    page = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True)
    page.goto(url)
    page.locator('[data-act="planner"]').click()
    live = page.evaluate('JSON.parse(localStorage.getItem("trucks-and-stuff-v1")).lanes')
    chip = page.locator('.unit-chip[data-key="1"]')
    chip.click()
    reserve = page.locator(".park-unit")
    card = page.locator(".drag-unit")
    rack = page.locator(".unit-rack")
    panel = page.locator("#panel")
    cdp = page.context.new_cdp_session(page)

    def center(el):
        rect = el.bounding_box()
        return {"x": rect["x"] + rect["width"]/2, "y": rect["y"] + rect["height"]/2}

    def touch(kind, point=None):
        cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [point] if point else []})

    row = panel.locator('.move-row[data-key="idle"]')
    profit = row.locator('span').last.inner_text()
    delivered = row.locator('b').inner_text()
    loss = row.locator('small').inner_text().split(" loses ")[1].split()[0]
    chip.scroll_into_view_if_needed()
    touch("touchStart", center(chip))
    lane = "cedar-lakeside"
    road = page.locator(f'.road-hit[data-key="{lane}"]')
    point = road.evaluate("""road => {
      for (let step = 1; step < 20; step++) {
        const p = road.getPointAtLength(road.getTotalLength()*step/20).matrixTransform(road.getScreenCTM());
        if (document.elementFromPoint(p.x,p.y) === road) return {x:p.x,y:p.y};
      }
    }""")
    touch("touchMove", point)
    lane_row = panel.locator(f'.move-row[data-key="{lane}"]')
    expect(card).to_contain_text(lane_row.locator("span").last.inner_text()+" profit")
    expect(card).to_contain_text(lane_row.locator("b").inner_text()+" plt delivered")
    touch("touchMove", center(page.locator('.station[data-key="lakeside"]')))
    expect(card).to_contain_text("profit")
    expect(card).to_contain_text("tomorrow")
    touch("touchMove", center(reserve))
    expect(card).to_contain_text("Park in reserve")
    expect(card).to_contain_text(profit+" profit")
    expect(card).to_contain_text(delivered+" plt delivered")
    expect(card).to_contain_text("Cedar → Crossroads · food tomorrow: -"+loss+" plt")
    touch("touchCancel")
    expect(card).to_have_count(0)
    expect(panel.locator('[data-act="file"]')).to_be_disabled()

    touch("touchStart", center(chip))
    touch("touchMove", center(reserve))
    expect(reserve).to_have_class(re.compile("drop-target"))
    touch("touchEnd")
    expect(rack.locator('[data-key="1"]')).to_contain_text("Reserve")
    assert page.evaluate('JSON.parse(localStorage.getItem("trucks-and-stuff-v1")).lanes') == live
    reserve.click()
    expect(panel.locator('.panel-status')).to_contain_text("already in reserve")
    panel.locator('[data-act="file"]').click()
    after = page.evaluate('JSON.parse(localStorage.getItem("trucks-and-stuff-v1")).lanes')
    assert 1 not in after['cedar-crossroads']['ids']
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"))
        check(browser, os.environ.get("UI_URL", "http://localhost:3000"))
        check_drag(browser, os.environ.get("UI_URL", "http://localhost:3000"))
        browser.close()
