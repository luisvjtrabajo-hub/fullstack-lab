import os, tempfile, subprocess, socket, time
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0)); port=sock.getsockname()[1]
    server=subprocess.Popen(['node','backend/server.js'],cwd=root,env={**os.environ,'PORT':str(port),'DB_FILE':tmp+'/qa.sqlite'})
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process','--no-zygote'])
            page=browser.new_page(viewport={'width':1440,'height':1100})
            errors=[];page.on('pageerror', lambda ex: errors.append(str(ex)))
            page.goto(f'http://127.0.0.1:{port}')
            page.get_by_role('button',name='Asignar P-2402',exact=True).click()
            page.get_by_role('status').get_by_text('Pedido asignado correctamente.').wait_for()
            page.get_by_role('button',name='Asignar P-2406',exact=True).click()
            page.get_by_role('status').get_by_text('Capacidad excedida:',exact=False).wait_for()
            page.get_by_role('button',name='Confirmar despacho →').click()
            page.get_by_role('status').get_by_text('Estado actualizado.').wait_for()
            page.reload()
            page.get_by_role('button',name='Marcar entregado ✓').wait_for()
            page.get_by_role('button',name='Del viaje',exact=True).click()
            page.get_by_text('Estudio Lino',exact=True).wait_for()
            page.get_by_role('button',name='Seleccionar R-102').click()
            page.get_by_role('button',name='Pendientes',exact=True).click()
            page.get_by_role('button',name='Asignar P-2406',exact=True).wait_for()
            page.set_viewport_size({'width':375,'height':812})
            page.wait_for_timeout(250)
            assert page.evaluate('document.documentElement.scrollWidth')<=375
            assert not errors,errors
            page.set_viewport_size({'width':1440,'height':1100})
            page.wait_for_timeout(300)
            page.screenshot(path=str(root/'capturas'/'pantalla.jpg'),type='jpeg',quality=90,full_page=True)
            browser.close()
            print('PASS: asignación, sobrecarga, despacho, recarga, móvil 375 px, sin pageerror.')
    finally:
        server.terminate();server.wait(timeout=10)
