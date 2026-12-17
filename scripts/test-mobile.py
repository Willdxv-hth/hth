"""Smoke-test the built game and standalone artifact with real Chromium touch input."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
from shutil import copy2, copytree
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import Browser, Route, expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
VIEWPORTS = ((320, 640), (667, 375), (820, 1180))


class ArtifactHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def check(browser: Browser, base: str, standalone: bool, width: int, height: int, api: str | None):
    url = base + ("/play.html" if standalone else "/hosted/play/")
    context = browser.new_context(
        viewport={"width": width, "height": height}, is_mobile=True,
        has_touch=True, device_scale_factor=1, locale="en-GB",
    )
    page = context.new_page()
    requests = []
    errors = []
    rejected = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("request", lambda request: requests.append(request.url))

    def intercept(route: Route):
        if urlsplit(route.request.url).netloc == urlsplit(base).netloc:
            route.continue_()
        else:
            rejected.append(route.request.url)
            route.abort("connectionrefused")

    try:
        page.route(re.compile(r"^https?://"), intercept)
        page.set_default_timeout(10_000)
        cdp = context.new_cdp_session(page)
        page.goto(url)
        page.locator(".game-canvas-host canvas").wait_for()
        if standalone:
            context.set_offline(True)

        def button(name: str):
            return page.get_by_role("button", name=name, exact=True)

        def check_width():
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Page overflows horizontally"

        check_width()
        expect(page.locator(".mission-ticket")).to_contain_text("Tutorial")
        if standalone:
            expect(page.locator(".cookie-bar")).to_have_count(0)
        else:
            for label in ("Essential only", "Allow analytics"):
                expect(button(label)).to_be_in_viewport(ratio=0.95)
            expect(page.locator(".game-world")).to_be_visible()
            assert not rejected, "Activity reported before consent"
            button("Allow analytics").tap()
            expect(page.locator(".cookie-bar")).to_have_count(0)
        # Exercise the practice world before switching to the independent demo.
        page.wait_for_function("document.querySelector('.game-canvas-host canvas')?.width > 1")
        practice_up = button("Move up").bounding_box()
        assert practice_up
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{
            "x": practice_up["x"] + practice_up["width"] / 2,
            "y": practice_up["y"] + practice_up["height"] / 2,
        }]})
        expect(page.locator(".mission-ticket")).to_contain_text("Bernard")
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        assert not page.evaluate("Object.keys(localStorage).some(k => k.startsWith('santas-25-days:v1:'))")
        button("Skip Tutorial").tap()
        button("Open demonstration options").tap()
        page.get_by_role("button", name=re.compile("Early Game")).tap()
        expect(page.get_by_role("dialog")).to_have_count(0)
        page.wait_for_function("document.querySelector('.game-canvas-host canvas')?.width > 1")
        for name in ("Move up", "Move left", "Move down", "Move right", "Interact"):
            control = button(name)
            expect(control).to_be_in_viewport(ratio=0.95)
            box = control.bounding_box()
            assert box and min(box["width"], box["height"]) >= 30, f"Too small: {name}"

        # The workshop wall stops Santa at its entrance. Wait for the minimap
        # rather than relying on a particular browser frame rate or hold time.
        box = button("Move up").bounding_box()
        position = page.locator(".game-minimap").first
        expect(position).to_have_attribute("aria-label", re.compile(r"tile 12, 12$"))
        cdp.send("Input.dispatchTouchEvent", {
            "type": "touchStart",
            "touchPoints": [{"x": box["x"] + box["width"] / 2, "y": box["y"] + box["height"] / 2}],
        })
        expect(position).to_have_attribute("aria-label", re.compile(r"tile 12, 9$"))
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        expect(button("Interact")).to_have_attribute("data-nearby", "workshop")
        tile = position.get_attribute("aria-label")
        button("Interact").tap()
        expect(page.get_by_role("dialog")).to_contain_text("Refill sleigh")
        button("Close").tap()
        button("Advent calendar").tap()
        expect(page.get_by_role("dialog").locator(".advent-door")).to_have_count(25)
        button("Close").tap()
        button("Accessibility").tap()
        contrast = page.get_by_role("switch", name="High contrast", exact=True)
        contrast.tap()
        expect(contrast).to_be_checked()
        button("Close").tap()
        check_width()

        if standalone:
            context.set_offline(False)  # Reload the HTML from the local artifact server.
        page.reload()
        expect(page.locator(".adventure.high-contrast")).to_be_visible()
        expect(position).to_have_attribute("aria-label", tile)
        assert page.evaluate("localStorage.getItem('santa-active-mode')") == "demo"
        if standalone:
            assert not [req for req in requests if req.startswith(("http:", "https:")) and req != url], requests
        elif api:
            assert any(req.startswith(api.rstrip("/") + "/v1/sessions") for req in rejected), (
                "Build with the supplied VITE_API_BASE_URL to test an unreachable API"
            )
        assert not errors, errors
        print(f"PASS {width}×{height} {'standalone' if standalone else 'hosted'}", flush=True)
    finally:
        context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium", help="Path to a local Chromium executable")
    parser.add_argument("--api-url", help="Assert the hosted build attempted session creation at this blocked test URL")
    args = parser.parse_args()
    with TemporaryDirectory() as directory:
        copytree(ROOT / "dist", Path(directory) / "hosted")
        copy2(ROOT / "play.html", directory)
        # Expose only built artifacts, on an ephemeral loopback port.
        handler = partial(ArtifactHandler, directory=directory)
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as playwright:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                browser = playwright.chromium.launch(executable_path=args.chromium)
                for standalone in (False, True):
                    for width, height in VIEWPORTS:
                        check(browser, f"http://127.0.0.1:{server.server_port}", standalone, width, height, args.api_url)
                browser.close()
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    main()
