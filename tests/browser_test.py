"""Local Chromium smoke test. Requires Python playwright and Chromium."""
from playwright.sync_api import sync_playwright
import pathlib, subprocess, time, zipfile, os
root=pathlib.Path(__file__).resolve().parents[1]
server=subprocess.Popen(['python3','-m','http.server','8765','--bind','127.0.0.1'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 time.sleep(.5)
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
  page=b.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto('http://127.0.0.1:8765/')
  page.locator('#sample').click();page.locator('.file-row .file-meta').filter(has_text='1600 × 1000').wait_for()
  page.locator('#format').select_option('webp');page.locator('#target').fill('50');page.locator('#run').click()
  page.locator('#status').filter(has_text='1 of 1 images processed.').wait_for(timeout=60000)
  assert 'Target not reached' not in page.locator('.file-meta').inner_text()
  assert page.locator('#comparison').is_visible(); print('Sample → WebP target 50 KB:',page.locator('.file-meta').inner_text())
  with page.expect_download() as d:page.locator('#zip').click()
  with zipfile.ZipFile(d.value.path()) as z:assert z.testzip() is None; assert z.namelist()[0].endswith('.webp')
  page.get_by_role('button',name='Crop',exact=True).click();page.locator('#crop-w').fill('800');page.locator('#crop-h').fill('400');page.locator('#crop-apply').click()
  page.locator('#target').fill('');page.locator('#advanced summary').click();page.locator('#rotate').select_option('90');page.locator('#format').select_option('jpg');page.locator('#run').click();page.locator('#status').filter(has_text='1 of 1 images processed.').wait_for(timeout=60000)
  assert '400 × 800' in page.locator('.file-meta').inner_text();print('Crop and rotate JPEG:',page.locator('.file-meta').inner_text())
  with page.expect_download() as d:page.get_by_role('button',name='↓ Save').click()
  assert pathlib.Path(d.value.path()).read_bytes()[:2]==b'\xff\xd8'; print('JPEG download verified')
  page.locator('#theme').click();assert page.locator('html').get_attribute('data-theme')=='dark'
  page.set_viewport_size({'width':375,'height':812});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');print('375px responsive layout verified')
  page.goto('http://127.0.0.1:8765/compress-image-to-100kb/');assert page.locator('#target').input_value()=='100';assert page.locator('#format').input_value()=='jpg'
  page.locator('#sample').click();page.locator('.file-meta').filter(has_text='1600 × 1000').wait_for();page.locator('#sample').click();page.locator('.file-meta').nth(1).filter(has_text='1600 × 1000').wait_for();page.locator('#run').click();page.locator('#status').filter(has_text='2 of 2 images processed.').wait_for(timeout=60000);print('Batch and 100 KB preset verified')
  assert not errors,errors
  b.close()
finally:server.terminate();server.wait()
