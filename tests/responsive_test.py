"""Check every published route at desktop, tablet and phone widths."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from xml.etree import ElementTree
import os, subprocess, time

root = Path(__file__).resolve().parents[1]
routes = [loc.text.split('/pixelshrink/', 1)[1] for loc in ElementTree.parse(root/'sitemap.xml').getroot().findall('.//{*}loc')]
server = subprocess.Popen(['python3','-m','http.server','8766','--bind','127.0.0.1'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
    time.sleep(.5)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
        page = browser.new_page()
        errors = []
        page.on('pageerror',lambda error: errors.append(str(error)))
        for width in (320,375,768,1024,1440):
            page.set_viewport_size({'width':width,'height':900})
            for route in routes:
                response = page.goto('http://127.0.0.1:8766/'+route,wait_until='domcontentloaded')
                assert response and response.ok, route
                assert page.locator('h1').count()==1, route
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (route,width)
                assert page.locator('main').is_visible(), route
            print(f'{len(routes)} pages at {width}px: no horizontal page overflow')
        out = root/'.design-results'/'responsive'; out.mkdir(parents=True,exist_ok=True)
        for width in (375,768,1440):
            page.set_viewport_size({'width':width,'height':900})
            for route in ('','tools/','resize-image/','privacy-policy/'):
                page.goto('http://127.0.0.1:8766/'+route,wait_until='domcontentloaded')
                page.screenshot(path=out/f'{route.strip("/") or "home"}-{width}.png',full_page=True)
        page.set_viewport_size({'width':375,'height':812})
        page.goto('http://127.0.0.1:8766/')
        assert not page.locator('.inventory').is_visible()
        assert not page.locator('.stats').is_visible()
        page.locator('#sample').click()
        page.locator('.file-meta').filter(has_text='1600 × 1000').wait_for()
        assert page.locator('.inventory').is_visible() and page.locator('.stats').is_visible()
        page.locator('#format').select_option('webp')
        page.locator('#run').click()
        page.locator('#status').filter(has_text='1 of 1 images processed.').wait_for(timeout=60000)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.evaluate('window.scrollTo(0,0)')
        page.screenshot(path=out/'processed-375.png',full_page=True)
        page.locator('#theme').click()
        page.evaluate('window.scrollTo(0,0)')
        page.screenshot(path=out/'dark-375.png',full_page=True)
        page.locator('#clear').click()
        assert not page.locator('.stats').is_visible()
        assert not errors, errors
        browser.close()
finally:
    server.terminate()
    server.wait()
