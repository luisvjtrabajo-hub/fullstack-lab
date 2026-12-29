import os, tempfile, subprocess, socket, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    with socket.socket() as s:
        s.bind(('127.0.0.1',0)); port=s.getsockname()[1]
    env={**os.environ,'PORT':str(port),'DB_PATH':tmp+'/inventory.sqlite'}
    proc=subprocess.Popen(['node','backend/server.js'],cwd=root,env=env)
    url=f'http://127.0.0.1:{port}'
    try:
        for _ in range(60):
            try:
                urllib.request.urlopen(url+'/api/catalog').close(); break
            except OSError: time.sleep(.1)
        else: raise RuntimeError('El servidor no arrancó')
        with sync_playwright() as p:
            b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process','--no-zygote'])
            page=b.new_page(viewport={'width':1440,'height':1100})
            errors=[];page.on('pageerror',lambda err:errors.append(str(err)))
            page.goto(url)
            page.get_by_role('button',name='Consultar disponibilidad').wait_for()
            def run(term,branch,status):
                page.get_by_label('SKU o alias').fill(term);page.get_by_label('Sucursal',exact=True).select_option(branch)
                page.get_by_role('button',name='Consultar disponibilidad').click()
                page.locator('.result .badge').get_by_text(status,exact=True).wait_for()
            run('BT-500','norte','Sin stock')
            run('BT-500','sur','No vigente')
            run('botella','centro','Ambiguo')
            run('BT-750','sur','Desconocido')
            run('BT-500','centro','Disponible')
            assert page.locator('.units').inner_text()=='12 unidades'
            page.reload();page.locator('.history tbody tr').first.wait_for();assert page.locator('.history tbody tr').count()==5
            run('BT-500','centro','Disponible')
            page.screenshot(path=str(root/'capturas/pantalla.jpg'),type='jpeg',quality=90,full_page=True)
            page.set_viewport_size({'width':375,'height':850})
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.get_by_role('button',name='Bitácora').click()
            page.get_by_label('Filtrar bitácora').select_option('ambiguo')
            assert page.locator('.history tbody tr').count()==1
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert not errors, errors
            b.close()
        print('OK: disponibilidad, sin stock, no vigente, ambiguo, desconocido, persistencia, filtro y 375 px')
    finally:
        proc.terminate();proc.wait(timeout=10)
