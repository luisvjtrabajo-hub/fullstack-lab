"""QA reproducible: requiere Playwright Python y Chromium local."""
import os, subprocess, time, urllib.request, socket
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
with socket.socket() as sock:
    sock.bind(('127.0.0.1',0))
    port=sock.getsockname()[1]
base=f'http://127.0.0.1:{port}'
server=subprocess.Popen(['node','backend/server.js'],cwd=root,env={**os.environ,'PORT':str(port),'DB_PATH':':memory:'},stdout=subprocess.DEVNULL)
try:
    for _ in range(50):
        try:
            urllib.request.urlopen(base,timeout=.5).close()
            break
        except OSError:
            time.sleep(.1)
    with sync_playwright() as p:
        options={'executable_path':os.environ['CHROMIUM_PATH']} if os.environ.get('CHROMIUM_PATH') else {}
        browser=p.chromium.launch(args=['--no-sandbox','--single-process','--no-zygote'],**options)
        page=browser.new_page(viewport={'width':1440,'height':1000},device_scale_factor=1)
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.goto(base)
        expect(page.locator('#editor-title')).to_have_text('Portal digital')
        expect(page.locator('#total')).not_to_have_text('—')
        page.screenshot(path=str(root/'capturas/pantalla.jpg'),type='jpeg',quality=82,full_page=True)
        page.locator('#new-service').click()
        page.locator('#catalog-name').fill('Servicio de prueba')
        page.locator('#catalog-price').fill('10.51')
        page.locator('#catalog-form button[type=submit]').click()
        expect(page.locator('#catalog-list')).to_contain_text('Servicio de prueba')
        page.locator('#new').click()
        page.locator('#title').fill('Propuesta de prueba')
        page.locator('#customer').fill('Cliente de prueba')
        page.locator('#catalog-select').select_option(label='Servicio de prueba · S/\u00a010.51')
        page.locator('#add-item').click()
        page.get_by_label('Cantidad Servicio de prueba').fill('3')
        page.locator('#discount').fill('12.50')
        expect(page.locator('#total')).to_contain_text('27.59')
        page.locator('#save').click()
        expect(page.locator('#status')).to_have_text('Borrador')
        page.locator('#issue').click()
        expect(page.locator('#status')).to_have_text('Emitida')
        expect(page.get_by_label('Precio Servicio de prueba')).to_be_disabled()
        page.locator('#approve').click()
        expect(page.locator('#status')).to_have_text('Aprobada')
        page.locator('#revise').click()
        expect(page.locator('#revision')).to_have_text('VERSIÓN 2')
        expect(page.locator('#status')).to_have_text('Borrador')
        page.locator('#discount').fill('0')
        expect(page.locator('#total')).to_contain_text('31.53')
        page.locator('#save').click()
        expect(page.locator('#status')).to_have_text('Borrador')
        page.locator('#duplicate').click()
        expect(page.locator('#editor-title')).to_contain_text('(copia)')
        expect(page.locator('#revision')).to_have_text('VERSIÓN 1')
        page.set_viewport_size({'width':375,'height':812})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors,errors
        browser.close()
        print('PASS: flujo real de cotización, emisión, decisión, revisión, copia y ancho 375 sin errores JS.')
finally:
    server.terminate()
    server.wait(timeout=5)
