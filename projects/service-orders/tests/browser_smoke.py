"""Prueba opcional de navegador: requiere Playwright y CHROMIUM_PATH."""
import os, subprocess, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    p=subprocess.Popen(['node','backend/server.mjs'],cwd=ROOT,env={**os.environ,'PORT':'0','DB_PATH':str(Path(tmp)/'db.sqlite')},stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True)
    try:
        url='http://127.0.0.1:'+p.stdout.readline().split()[-1]
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process','--no-zygote'])
            page=browser.new_page(viewport={'width':1440,'height':1000},device_scale_factor=1); errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(url);expect(page.locator('#lista .row')).to_have_count(4)
            page.get_by_role('button',name='+ Nueva orden').click()
            page.get_by_label('Asunto').fill('Diagnóstico de equipo de red')
            page.get_by_label('Sitio').fill('Laboratorio Oeste')
            page.get_by_label('Prioridad').select_option('Alta')
            page.get_by_role('button',name='Registrar orden').click()
            expect(page.locator('#detalle h2').first).to_have_text('Diagnóstico de equipo de red')
            page.get_by_label('Técnico').fill('Técnico C')
            page.get_by_role('button',name='Asignar responsable').click()
            page.get_by_role('button',name='Iniciar trabajo').click()
            page.get_by_label('Descripción de solución').fill('Conexión revisada y prueba funcional completada.')
            page.get_by_role('button',name='Resolver orden').click()
            expect(page.locator('#detalle .badge')).to_have_text('Resuelta')
            page.reload();expect(page.locator('#lista .row')).to_have_count(5)
            page.get_by_role('button',name='Diagnóstico de equipo de red',exact=False).click()
            expect(page.locator('#detalle .badge')).to_have_text('Resuelta')
            expect(page.locator('.history article')).to_have_count(4)
            page.screenshot(path=str(ROOT/'capturas/pantalla.jpg'),type='jpeg',quality=87,full_page=True)
            page.get_by_label('Motivo de reapertura').fill('Prueba adicional requerida por el equipo.')
            page.get_by_role('button',name='Reabrir orden').click()
            expect(page.locator('#detalle .badge')).to_have_text('En curso')
            page.locator('#filtro').select_option('En curso')
            expect(page.locator('#lista .row')).to_have_count(2)
            page.set_viewport_size({'width':375,'height':812})
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert not errors,errors
            browser.close()
            print('Flujo real: creación, asignación, inicio, resolución, persistencia, reapertura, filtro, móvil 375 px. OK')
    finally:p.terminate();p.wait(timeout=5);p.stdout.close()
