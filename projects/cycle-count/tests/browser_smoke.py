"""Prueba visual opcional: requiere Playwright Python y un Chromium instalado."""
import os, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from backend.server import make_server
with tempfile.TemporaryDirectory() as d:
    server=make_server(str(Path(d)/'qa.sqlite'))
    th=threading.Thread(target=server.serve_forever,daemon=True);th.start()
    try:
        with sync_playwright() as p:
            opts={'headless':True}
            if os.getenv('CHROMIUM_PATH'):
                opts['executable_path']=os.environ['CHROMIUM_PATH']
                opts['args']=['--no-sandbox','--single-process','--no-zygote']
            browser=p.chromium.launch(**opts)
            page=browser.new_page(viewport={'width':1440,'height':1000},device_scale_factor=1)
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto('http://127.0.0.1:'+str(server.server_port))
            expect(page.locator('#done')).to_have_text('0')
            for j,n in enumerate([9,24,16,28,18,10]):
                row=page.locator('#rows tr').nth(j);row.get_by_role('button',name='Registrar').click()
                page.locator('input[name=count]').fill(str(n))
                page.get_by_role('button',name='Guardar conteo').click()
                expect(page.locator('#done')).to_have_text(str(j+1))
                expect(row.locator('button')).to_have_text('Editar')
            expect(page.locator('#rows tr').first.locator('.pill')).to_have_text('-3')
            expect(page.locator('#net')).to_have_text('-5')
            page.reload();expect(page.locator('#done')).to_have_text('6')
            page.screenshot(path='capturas/pantalla.jpg',type='jpeg',quality=83,full_page=True)
            page.locator('#review-body textarea').fill('Diferencias verificadas en los productos del ciclo ficticio.')
            page.get_by_role('button',name='Enviar a revisión').click()
            expect(page.locator('#state')).to_have_text('● En revisión')
            expect(page.locator('#rows tr').first.get_by_text('Bloqueado')).to_be_visible()
            page.get_by_role('button',name='Reabrir conteo').click()
            expect(page.locator('#state')).to_have_text('● Abierto')
            page.locator('#rows tr').first.get_by_role('button',name='Editar').click()
            page.locator('input[name=count]').fill('12')
            page.get_by_role('button',name='Guardar conteo').click()
            expect(page.locator('#net')).to_have_text('-2')
            page.locator('#review-body textarea').fill('Corrección validada y diferencias restantes revisadas.')
            page.get_by_role('button',name='Enviar a revisión').click()
            expect(page.locator('#state')).to_have_text('● En revisión')
            page.get_by_role('button',name='Cerrar ciclo').click()
            expect(page.locator('#state')).to_have_text('● Cerrado')
            page.set_viewport_size({'width':375,'height':812})
            page.reload();expect(page.locator('#done')).to_have_text('6')
            assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            expect(page.locator('#state')).to_have_text('● Cerrado')
            assert not errors,errors
            browser.close()
            print('Playwright PASS: conteos, diferencia, recarga persistente, revisión, reapertura, cierre; 375 px sin desbordamiento; sin errores JS.')
    finally:
        server.shutdown();server.server_close();th.join()
