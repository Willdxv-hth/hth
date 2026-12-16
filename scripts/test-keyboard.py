"""Walk the first route with real key events in a disposable browser profile."""
import argparse
from pathlib import Path
import re
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('url', help='Local game URL ending in /play/')
parser.add_argument('--captures', type=Path)
args = parser.parse_args()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport={'width': 1280, 'height': 800})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(args.url)
    position = page.locator('.mini-frame canvas')
    prompt = page.locator('.field-hint')
    dialog = page.get_by_role('dialog')
    press = page.keyboard.press

    def capture(name):
        if args.captures:
            page.screenshot(path=args.captures / (name + '.png'))

    def walk(direction, steps=1):
        for _ in range(steps):
            tile = position.get_attribute('aria-label')
            press('Arrow' + direction)
            expect(position).not_to_have_attribute('aria-label', tile)

    expect(page.locator('.brand')).to_have_attribute('href', 'https://santadventure.org/')
    expect(prompt).to_be_visible()
    page.wait_for_timeout(1000)
    walk('Left')
    expect(prompt).to_contain_text('Bernard')
    press('e')
    expect(dialog).to_contain_text('Show full message')
    press('Enter')
    expect(dialog).to_contain_text('Got it')
    capture('Bernard')
    press('Enter')
    expect(dialog).to_have_count(0)
    walk('Left', 5)
    walk('Up')
    expect(prompt).to_contain_text('Deliver presents')
    capture('Doorstep')
    press('e')
    expect(prompt).to_contain_text('Help unload')
    before = prompt.inner_text()
    press('e')
    expect(prompt).not_to_have_text(before)
    capture('Countdown')
    expect(prompt).to_contain_text('Delivery complete', timeout=12000)
    capture('Delivered')
    walk('Down')
    walk('Right', 6)
    walk('Up', 2)
    expect(prompt).to_contain_text('Refill sleigh')
    capture('Restock')
    press('e')
    expect(prompt).to_contain_text('crooked tree')
    walk('Down', 2)
    walk('Right', 7)
    walk('Down', 3)
    press('e')
    expect(dialog).to_contain_text('Star left')
    press('ArrowRight')
    press('ArrowRight')
    expect(dialog).to_contain_text('Star centred')
    press('Enter')
    expect(prompt).to_contain_text('Finish Tutorial')
    press('Enter')
    expect(page.get_by_role('button', name='Open demonstration options')).to_be_visible()
    assert not errors, errors
    print('PASS keyboard tutorial')

    # Select a demo profile so calendar coverage is independent of real UK dates.
    page.get_by_role('button', name='Open demonstration options').click()
    page.get_by_role('button', name=re.compile('Early Game')).click()
    page.get_by_role('button', name='Advent calendar').click()
    door = page.locator('.advent-door[data-day="8"]')
    door.focus()
    press('Enter')
    card = page.locator('.day-postcard')
    expect(card).to_contain_text('Frozen Fjords')
    expect(card).to_contain_text('Mark safe water crossings')
    page.wait_for_timeout(500)
    capture('Calendar')
    press('Tab')
    press('Enter')
    expect(door).to_be_focused()
    press('Enter')
    expect(card.locator('.btn-primary')).to_be_focused()
    press('Enter')
    expect(position).to_have_attribute('aria-label', re.compile('Frozen Fjords'))
    assert not errors, errors
    print('PASS calendar map, back and travel')
    browser.close()
