import tempfile, threading, os
from pathlib import Path
from playwright.sync_api import sync_playwright
from backend.server import make_server
with tempfile.TemporaryDirectory() as t:
    server=make_server(Path(t)/'test.sqlite',0);threading.Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process','--no-zygote'])
        ctx=browser.new_context(viewport={'width':375,'height':850},accept_downloads=True);page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url);page.click('#sample');page.wait_for_function("document.querySelector('#total').textContent==='8'")
        assert page.locator('#invalid').inner_text()=='4'
        page.select_option('#filter','errors');assert page.locator('.row').count()==4
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.reload();page.wait_for_function("document.querySelector('#total').textContent==='8'")
        with page.expect_download() as info:page.click('#export')
        assert info.value.suggested_filename=='reporte-lote-1.csv'
        file=Path(t)/'empresas-ficticias.csv';file.write_text('codigo,empresa,tipo,identificador,importe\nAA-222,Bazar Sol,cliente,EMP-000001,11\nAA-222,Taller Mar,proveedor,EMP-000002,12')
        page.set_input_files('#file',str(file));page.click('#import');page.wait_for_function("document.querySelector('#total').textContent==='2'");assert page.locator('#invalid').inner_text()=='1'
        page.reload();page.wait_for_function("document.querySelector('#total').textContent==='2'")
        page.get_by_role('button',name='Empresas · ejemplo de control · 8 filas').click()
        page.wait_for_function("document.querySelector('#total').textContent==='8'")
        assert not errors,errors
        page.set_viewport_size({'width':1440,'height':1100});page.screenshot(path='capturas/pantalla.jpg',type='jpeg',quality=88,full_page=True)
        browser.close()
    server.shutdown()
print('PASS: importación de ejemplo y archivo, errores/filtros, recarga, descarga, 375px sin overflow ni pageerror')
