"""Run against a local build with Python Playwright and Chromium installed."""
import os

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
    click("plan-move", "crossroads-northmarket-food")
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
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"))
        check(browser, os.environ.get("UI_URL", "http://localhost:3000"))
        browser.close()
