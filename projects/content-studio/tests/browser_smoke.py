import os, subprocess, tempfile, time, urllib.request, socket
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with socket.socket() as s:
    s.bind(('127.0.0.1',0)); port=s.getsockname()[1]
url=f'http://127.0.0.1:{port}'
with tempfile.TemporaryDirectory() as tmp:
    proc=subprocess.Popen(['node','backend/server.js'],cwd=root,env={**os.environ,'PORT':str(port),'DB_FILE':str(Path(tmp)/'demo.sqlite')})
    try:
        for i in range(80):
            try:
                urllib.request.urlopen(url+'/api/articles').close(); break
            except OSError: time.sleep(.05)
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ['CHROMIUM_PATH'],args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process','--no-zygote'])
            page=browser.new_page(viewport={'width':1440,'height':1050}); errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(url)
            page.get_by_role('button',name='+ Nuevo').click()
            page.get_by_label('Título',exact=True).fill('Cuadernos de otoño')
            page.get_by_label('Slug',exact=True).fill('cuadernos-otono')
            page.get_by_label('Resumen',exact=True).fill('Ideas sencillas para recuperar el hábito de escribir.')
            page.get_by_label('Contenido',exact=True).fill('Dedicar veinte minutos a una libreta es una manera de ordenar el día.\n\nEsta edición comparte pequeñas prácticas y preguntas para recordar lo que aprendemos.')
            page.get_by_role('button',name='Guardar borrador').click()
            page.get_by_role('status').get_by_text('Borrador guardado').wait_for()
            page.get_by_role('button',name='Vista previa').click()
            page.locator('.preview').get_by_role('heading',name='Cuadernos de otoño').wait_for()
            page.get_by_role('button',name='Editar campos').click()
            page.get_by_role('button',name='Publicar versión').click()
            page.get_by_role('status').get_by_text('Publicación actualizada').wait_for()
            page.get_by_role('button',name='Sitio publicado').click()
            page.locator('.public').get_by_role('heading',name='Cuadernos de otoño').wait_for()
            page.get_by_role('button',name='Editor',exact=True).click()
            page.get_by_label('Título',exact=True).fill('Cuadernos para cada estación')
            page.get_by_role('button',name='Guardar borrador').click()
            page.get_by_role('status').get_by_text('Borrador guardado').wait_for()
            page.get_by_role('button',name='Sitio publicado').click()
            page.locator('.public').get_by_role('heading',name='Cuadernos de otoño').wait_for()
            assert page.locator('.public').get_by_role('heading',name='Cuadernos para cada estación').count()==0
            page.get_by_role('button',name='Editor',exact=True).click()
            page.get_by_role('button',name='Publicar versión').click()
            page.get_by_role('status').get_by_text('Publicación actualizada').wait_for()
            page.get_by_role('button',name='Sitio publicado').click()
            page.locator('.public').get_by_role('heading',name='Cuadernos para cada estación').wait_for()
            page.goto(url+'/publico')
            page.locator('.public').get_by_role('heading',name='Cuadernos para cada estación').wait_for()
            page.get_by_role('button',name='Editor',exact=True).click()
            page.locator('aside').get_by_role('button',name='Cuadernos para cada estación',exact=False).click()
            page.locator('.rev').get_by_text('Archivada').wait_for()
            page.set_viewport_size({'width':375,'height':820})
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.get_by_role('button',name='Sitio publicado').click()
            page.locator('.public').get_by_role('heading',name='Cuadernos para cada estación').wait_for()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.get_by_role('button',name='Editor',exact=True).click()
            page.set_viewport_size({'width':1440,'height':1050})
            page.screenshot(path=str(root/'capturas/pantalla.jpg'),type='jpeg',quality=87,full_page=True)
            page.get_by_role('button',name='Retirar publicación').click()
            page.get_by_role('status').get_by_text('Publicación retirada').wait_for()
            page.get_by_role('button',name='Sitio publicado').click()
            page.wait_for_timeout(200)
            assert page.locator('.public').get_by_role('heading',name='Cuadernos para cada estación').count()==0
            assert not errors, errors
            browser.close()
            print('PASS: editor, vista previa, publicación, borrador aislado, republicación, recarga, retiro, 375 px y sin pageerror.')
    finally:
        proc.terminate();proc.wait(timeout=5)
