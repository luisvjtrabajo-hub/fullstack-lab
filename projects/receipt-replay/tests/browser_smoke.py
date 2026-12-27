"""Prueba navegador opcional: Playwright Python y Chromium instalados en entorno QA."""
import os, tempfile, subprocess, json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
with tempfile.TemporaryDirectory() as d:
    env={**os.environ,'PORT':'0','RECEIPT_DB':str(Path(d)/'demo.sqlite')}
    server=subprocess.Popen(['node','backend/server.js'],env=env,stdout=subprocess.PIPE,text=True)
    try:
        url=server.stdout.readline().strip().split(' ')[-1]
        assert url.startswith('http://127.0.0.1:')
        with sync_playwright() as p:
            opts={'headless':True}
            if os.getenv('CHROMIUM_PATH'):
                opts.update(executable_path=os.environ['CHROMIUM_PATH'],args=['--no-sandbox','--single-process','--no-zygote'])
            browser=p.chromium.launch(**opts)
            page=browser.new_page(viewport={'width':1440,'height':1000},device_scale_factor=1)
            errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(url)
            expect(page.locator('#applied')).to_have_text('v1')
            page.get_by_role('button',name='Recibir mensaje').click()
            expect(page.locator('#latest')).to_have_text('v2')
            expect(page.locator('#applied')).to_have_text('v1')
            expect(page.locator('#diffs')).to_have_text('2')
            expect(page.locator('#compare-rows tr').first).to_contain_text('+3')
            page.get_by_role('button',name='Recibir mensaje').click()
            expect(page.locator('#flash')).to_contain_text('Reenvío idéntico')
            page.locator('#payload').fill(json.dumps([{'sku':'P-101','quantity':999}]))
            page.get_by_role('button',name='Recibir mensaje').click()
            expect(page.locator('#flash')).to_contain_text('Conflicto')
            expect(page.locator('#compare-rows tr').first).to_contain_text('+3')
            page.get_by_role('button',name='Cargar ejemplo v2').click()
            page.reload();expect(page.locator('#latest')).to_have_text('v2')
            expect(page.locator('#applied')).to_have_text('v1')
            page.screenshot(path='capturas/pantalla.jpg',type='jpeg',quality=82,full_page=True)
            page.get_by_role('button',name='Aplicar última versión').click()
            expect(page.locator('#applied')).to_have_text('v2')
            expect(page.locator('#diffs')).to_have_text('0')
            expect(page.get_by_role('button',name='Aplicar última versión')).to_be_disabled()
            page.locator('#version').fill('1')
            page.locator('#payload').fill(json.dumps([{'sku':'P-101','quantity':12},{'sku':'P-102','quantity':8},{'sku':'P-103','quantity':20}]))
            page.get_by_role('button',name='Recibir mensaje').click()
            expect(page.locator('#flash')).to_contain_text('Reenvío idéntico')
            expect(page.locator('#applied')).to_have_text('v2')
            page.set_viewport_size({'width':375,'height':812})
            page.reload();expect(page.locator('#applied')).to_have_text('v2')
            assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            assert not errors,errors
            browser.close()
            print('Playwright PASS: v2 recibida sin aplicar, diferencia, reenvío, conflicto, persistencia, aplicación, versión antigua no revierte, vista 375 px y cero errores JS.')
    finally:server.terminate();server.wait()
