"""Run against a local API-enabled build. Intercept all activity traffic."""
import sys
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/')
requests = []

def intercept(route):
    request = route.request
    if urlsplit(request.url).netloc == urlsplit(base).netloc:
        return route.continue_()
    path = urlsplit(request.url).path
    if request.method != 'OPTIONS':
        requests.append(path)
    route.fulfill(status=200, headers={'Access-Control-Allow-Origin':base,
                  'Access-Control-Allow-Headers':'authorization, content-type',
                  'Access-Control-Allow-Methods':'POST, GET, OPTIONS'},
                  json={'session_id':'demo', 'write_token':'fixture'})

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    context = browser.new_context()
    context.route('**/*', intercept)
    game = context.new_page()
    game.goto(base + '/play/')
    game.get_by_role('button', name='Skip Tutorial').click()
    game.keyboard.press('ArrowLeft')
    game.wait_for_timeout(500)
    assert not requests, requests
    game.get_by_text('Essential only', exact=True).click()
    game.reload()
    game.locator('.game-world canvas').wait_for()
    expect(game.locator('.cookie-bar')).to_have_count(0)
    game.keyboard.press('ArrowLeft')
    game.wait_for_timeout(500)
    assert not requests, requests

    site = context.new_page()
    site.goto(base + '/support/')
    expect(site.locator('.cookie-bar')).to_have_count(0)
    site.get_by_role('button', name='Cookie settings').click()
    site.get_by_text('Allow analytics', exact=True).click()
    game.bring_to_front()
    with game.expect_request('**/v1/sessions', timeout=5000):
        game.keyboard.press('ArrowRight')
    game.wait_for_timeout(400)
    assert '/v1/sessions' in requests
    game.get_by_role('button', name='Accessibility', exact=True).click()
    switch = game.get_by_role('switch', name='Share anonymous live activity')
    expect(switch).to_be_checked()
    switch.uncheck()
    game.wait_for_timeout(500)
    assert '/v1/sessions/demo/disconnect' in requests
    site.goto(base + '/')
    site.get_by_role('button', name='Cookie settings').click()
    expect(site.locator('.cookie-bar')).to_contain_text('Analytics are off')
    print('PASS no activity before consent or after decline, cross-tab opt-in, withdrawal and reload')
    browser.close()
