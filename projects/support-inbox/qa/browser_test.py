"""QA visual opcional. Requiere Python Playwright y Chromium local (CHROMIUM_PATH)."""
import os, subprocess, time, urllib.request, socket
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]
with socket.socket() as s:
    s.bind(('127.0.0.1',0))
    port=s.getsockname()[1]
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
        options={}
        if os.environ.get('CHROMIUM_PATH'):
            options['executable_path']=os.environ['CHROMIUM_PATH']
        browser=p.chromium.launch(args=['--no-sandbox','--single-process','--no-zygote'],**options)
        page=browser.new_page(viewport={'width':1440,'height':1000},device_scale_factor=1)
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(base)
        expect(page.locator('#customer')).to_have_text('Cliente Demo Alba')
        page.screenshot(path=str(root/'capturas/pantalla.jpg'),type='jpeg',quality=82,full_page=True)
        faq=page.locator('.faq').filter(has_text='¿Cuál es el horario?')
        faq.get_by_role('button',name='Editar').click()
        page.locator('#faq-answer').fill('Horario aprobado de prueba.')
        page.locator('#faq-form button[type=submit]').click()
        expect(faq).to_contain_text('Horario aprobado de prueba.')
        page.locator('#new').click()
        page.locator('#new-customer').fill('Caso de prueba')
        page.locator('#new-form button[type=submit]').click()
        expect(page.locator('#customer')).to_have_text('Caso de prueba')
        def receive(message):
            page.locator('#query').fill(message)
            page.locator('#incoming button').click()
            expect(page.locator('#query')).to_have_value('')
        receive('CUAL ES EL HORARIO?')
        expect(page.locator('.message.bot')).to_contain_text('Horario aprobado de prueba.')
        receive('Caso no reconocido')
        expect(page.locator('#status')).to_have_text('Pendiente')
        receive('Otro caso')
        expect(page.locator('.message.system')).to_have_count(1)
        page.locator('#claim').click()
        expect(page.locator('#status')).to_have_text('Asignada')
        receive('¿Cuál es el horario?')
        expect(page.locator('.message.bot')).to_have_count(1)
        page.locator('#response').fill('Respuesta manual de prueba')
        page.locator('#reply button').click()
        expect(page.locator('.message.agent')).to_contain_text('Respuesta manual de prueba')
        page.locator('#close').click()
        expect(page.locator('#status')).to_have_text('Cerrada')
        expect(page.locator('#query')).to_be_disabled()
        page.set_viewport_size({'width':375,'height':812})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors, errors
        browser.close()
        print('PASS: flujo UI y ancho 375 sin overflow ni errores JS.')
finally:
    server.terminate()
    server.wait(timeout=5)
