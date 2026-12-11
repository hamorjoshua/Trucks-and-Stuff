"""Check the mobile forecast sheets against a running build using Python Playwright."""
import os

from playwright.sync_api import expect, sync_playwright


def check(page):
    page.goto(os.environ.get("UI_URL", "http://localhost:3000"))
    survey = page.locator(".survey")
    survey.wait_for()
    frame = survey.bounding_box()
    surface = page.locator(".map-surface").bounding_box()
    assert abs(surface["width"] - frame["width"]) < 1

    corridor = page.locator('.road-hit[data-key^="crossroads-northmarket"]')
    expect(corridor).to_have_count(1)
    expect(corridor).to_have_css("stroke-width", "24px")
    expect(page.locator(".road.running .trace").first).to_have_css("stroke", "rgb(252, 249, 242)")
    corridor.press("Enter")

    dialog = page.locator("dialog[open]")
    body = dialog.locator(".panel-body")
    cards = dialog.locator(".route-drop")
    expect(cards).to_have_count(2)
    for card in cards.all():
        body.evaluate("el => el.scrollTop = 0")
        pin = card.locator(".pin-forecast")
        pin.scroll_into_view_if_needed()
        top = card.bounding_box()["y"]
        pin.click()
        expect(dialog.locator(".is-pinned")).to_have_count(1)
        body.evaluate("el => el.scrollTop += 80")
        assert body.evaluate("el => el.scrollTop") >= 80
        assert abs(card.bounding_box()["y"] - top) < 1
        expect(pin).to_have_attribute("aria-pressed", "true")
        pin.click()
        expect(dialog.locator(".is-pinned")).to_have_count(0)

    dialog.get_by_role("button", name="Northmarket", exact=True).click()
    expect(dialog.locator(".forecast-box h3").first).to_contain_text("receiving forecast")
    dialog.locator('.route-row[data-key="crossroads-northmarket-food"]').click()
    dialog.get_by_role("button", name="Crossroads", exact=True).click()
    expect(dialog.locator(".hub-leg.in").first).to_contain_text("Ready for Day")
    expect(dialog.locator(".hub-leg-head").first).to_contain_text("Ordered & On-hand")

    for width, height in [(390, 844), (667, 375)]:
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_function("""() => {
          const map = document.querySelector('.survey').getBoundingClientRect();
          const sheet = document.querySelector('dialog').getBoundingClientRect();
          return sheet.top >= map.top + 7.9 && sheet.bottom <= map.bottom - 7.9 &&
            sheet.left >= map.left + 7.9 && sheet.right <= map.right - 7.9;
        }""")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"))
        check(browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True))
        browser.close()
