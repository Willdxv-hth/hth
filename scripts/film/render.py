"""Run with Vite serving the repo on port 5299. Needs Playwright and FFmpeg."""
import base64
import subprocess
from playwright.sync_api import sync_playwright

with sync_playwright() as w:
    browser = w.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page()
    page.goto('http://localhost:5299/')
    page.evaluate("""async () => {
        await document.fonts.load('700 20px "Pixelify Sans"')
        window.frame=(await import('/scripts/film/scene.js')).frame
    }""")
    encoder = subprocess.Popen(['ffmpeg','-loglevel','error','-y','-framerate','24','-f','image2pipe','-i','-',
        '-vf','scale=1280:720:flags=neighbor','-c:v','libx264','-pix_fmt','yuv420p','-crf','16','-threads','4','/tmp/film.mp4'],stdin=subprocess.PIPE)
    for i in range(28*24):
        encoder.stdin.write(base64.b64decode(page.evaluate('t=>window.frame(t)',i/24)))
    encoder.stdin.close()
    assert encoder.wait()==0
    browser.close()
