"""Prueba opcional de navegador: requiere Playwright y CHROMIUM_PATH."""
import os, subprocess, tempfile, sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    p=subprocess.Popen([sys.executable,'backend/server.py','--port','0'],cwd=ROOT,env={**os.environ,'DB_PATH':str(Path(tmp)/'db.sqlite')},stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True)
    try:
        url='http://127.0.0.1:'+p.stdout.readline().strip()
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process','--no-zygote'])
            page=browser.new_page(viewport={'width':1440,'height':1100},device_scale_factor=1);errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(url);expect(page.locator('.category')).to_have_count(4)
            page.get_by_role('button',name='+ Nueva categoría').click()
            page.get_by_label('Nombre',exact=True).fill('Infraestructura')
            page.get_by_label('Límite (S/)').fill('450.50')
            page.get_by_role('button',name='Crear categoría').click()
            expect(page.locator('.category')).to_have_count(5)
            page.locator('#gasto select').select_option('5')
            page.get_by_label('Concepto').fill('Revisión de equipos')
            page.get_by_label('Monto (S/)').fill('75.25')
            page.get_by_role('button',name='Registrar gasto').click()
            expect(page.locator('#aviso')).to_have_text('Gasto registrado correctamente.')
            page.get_by_label('Concepto').fill('Exceso de prueba')
            page.get_by_label('Monto (S/)').fill('500')
            page.get_by_role('button',name='Registrar gasto').click()
            expect(page.locator('#aviso')).to_have_text('El gasto supera el presupuesto disponible')
            page.reload();expect(page.locator('.entry')).to_have_count(6)
            entry=page.locator('.entry').filter(has_text='Revisión de equipos')
            expect(entry).to_be_visible();entry.get_by_role('button',name='Anular').click()
            page.get_by_label('Motivo',exact=True).fill('Registro de prueba revertido.')
            page.get_by_role('button',name='Anular gasto').click()
            expect(entry.get_by_text('Anulado',exact=True)).to_be_visible()
            expect(page.locator('.category').filter(has_text='Infraestructura').locator('.saldo')).to_contain_text('450.50')
            page.locator('#filtro').select_option('anulados');expect(page.locator('.entry')).to_have_count(1)
            page.locator('#filtro').select_option('todos');expect(page.locator('.entry')).to_have_count(6)
            page.screenshot(path=str(ROOT/'capturas/pantalla.jpg'),type='jpeg',quality=87,full_page=True)
            page.set_viewport_size({'width':375,'height':812});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert not errors,errors
            browser.close();print('Flujo real: categoría, gasto, exceso rechazado, recarga, anulación, filtro, móvil 375 px. OK')
    finally:p.terminate();p.wait(timeout=5);p.stdout.close()
