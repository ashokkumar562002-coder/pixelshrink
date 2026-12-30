"""Visual crop area selection, resizing and transparent-background regression."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, subprocess, time
root=Path(__file__).resolve().parents[1]
server=subprocess.Popen(['python3','-m','http.server','8767','--bind','127.0.0.1'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 time.sleep(.5)
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
  page=b.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto('http://127.0.0.1:8767/crop-image/')
  page.locator('#sample').click()
  page.locator('#crop-dialog').wait_for(state='visible')
  page.locator('#crop-img').evaluate('img=>img.decode()')
  r=page.locator('#crop-img').bounding_box()
  page.mouse.move(r['x']+r['width']*.2,r['y']+r['height']*.2);page.mouse.down()
  page.mouse.move(r['x']+r['width']*.7,r['y']+r['height']*.6,steps=8);page.mouse.up()
  w=int(page.locator('#crop-w').input_value());h=int(page.locator('#crop-h').input_value())
  assert abs(w-800)<15 and abs(h-400)<15,(w,h)
  corner=page.locator('[data-handle=se]').bounding_box()
  page.mouse.move(corner['x']+corner['width']/2,corner['y']+corner['height']/2);page.mouse.down()
  page.mouse.move(r['x']+r['width']*.8,r['y']+r['height']*.75,steps=6);page.mouse.up()
  w2=int(page.locator('#crop-w').input_value());h2=int(page.locator('#crop-h').input_value())
  assert w2>w and h2>h
  page.locator('#crop-apply').click();page.locator('#run').click()
  page.locator('#status').filter(has_text='1 of 1 images processed.').wait_for(timeout=60000)
  assert f'{w2} × {h2}' in page.locator('.file-meta').inner_text()
  print('Drag crop and resize handle:',w2,h2)
  page.goto('http://127.0.0.1:8767/remove-background/')
  page.locator('#sample').click();page.locator('.file-meta').filter(has_text='1600 × 1000').wait_for()
  page.get_by_role('button',name='Select background',exact=True).click()
  page.locator('#background-apply').wait_for(state='visible')
  page.wait_for_function("!document.querySelector('#background-apply').disabled && document.querySelector('#background-feedback').textContent.includes('removed')")
  rect=page.locator('#background-original').bounding_box()
  page.mouse.click(rect['x']+rect['width']*.08,rect['y']+rect['height']*.08)
  page.locator('#background-apply').click()
  page.locator('#run').click();page.locator('#status').filter(has_text='1 of 1 images processed.').wait_for(timeout=60000)
  assert 'Background removed' in page.locator('.file-meta').inner_text()
  pixels=page.locator('#result-img').evaluate("""async img=>{await img.decode();const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);return [ctx.getImageData(1,1,1,1).data[3],ctx.getImageData(800,550,1,1).data[3]]}""")
  assert pixels==[0,255],pixels
  with page.expect_download() as d:page.locator('#download-single').click()
  assert d.value.suggested_filename.endswith('.png') and Path(d.value.path()).read_bytes()[:8]==b'\x89PNG\r\n\x1a\n'
  print('Transparent PNG download and intact subject verified')
  page.set_viewport_size({'width':375,'height':812})
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  page.get_by_role('button',name='Select background',exact=True).click()
  assert page.locator('#background-dialog').is_visible()
  page.screenshot(path=root/'.design-results'/'background-mobile.png')
  assert not errors,errors
  b.close()
finally:
 server.terminate();server.wait()
