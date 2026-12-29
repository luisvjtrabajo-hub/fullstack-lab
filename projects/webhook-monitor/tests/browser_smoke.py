from check import API, ROOT
from pathlib import Path
from playwright.sync_api import sync_playwright
import tempfile,os
with tempfile.TemporaryDirectory() as d:
 a=API(Path(d)/'data.json')
 try:
  with sync_playwright() as p:
   browser=p.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process','--no-zygote'])
   pg=browser.new_page(viewport={'width':1440,'height':1050});errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(a.url)
   pg.select_option('#mode','correcto');pg.click('form button');pg.wait_for_function("document.querySelector('#notice').textContent.includes('Procesado')")
   pg.select_option('#source','Inventario');pg.select_option('#mode','fallo');pg.click('form button');pg.wait_for_selector('#retry');pg.click('#retry');pg.wait_for_function("document.querySelector('#notice').textContent.includes('Reintento completado')")
   pg.reload();pg.wait_for_function("document.querySelector('#metrics').textContent.includes('Reintentos1')")
   pg.select_option('#source','Facturación');pg.select_option('#mode','fallo');pg.click('form button');pg.wait_for_selector('#retry')
   pg.screenshot(path=str(ROOT/'capturas/pantalla.jpg'),type='jpeg',quality=90,full_page=True)
   pg.select_option('#mode','firma');pg.click('form button');pg.wait_for_function("document.querySelector('#notice').textContent.includes('firma alterada')")
   pg.set_viewport_size({'width':375,'height':812});assert pg.evaluate('document.documentElement.scrollWidth===innerWidth');assert not errors,errors
   browser.close()
 finally:a.close()
print('PASS: simulación, fallo, reintento, recarga, firma alterada, 375 px sin desbordamiento ni errores JS.')
