import os,tempfile,threading,uuid,json,urllib.request,sqlite3
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from backend.server import make_server
with tempfile.TemporaryDirectory() as t:
    db=Path(t)/'test.sqlite';server=make_server(db,0);threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}'
    def post(d):
        req=urllib.request.Request(url+'/api/counts',json.dumps(d).encode(),{'Content-Type':'application/json'})
        with urllib.request.urlopen(req) as r:return json.load(r)
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process','--no-zygote'])
            ctx=browser.new_context(viewport={'width':375,'height':800});page=ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(url);expect(page.locator('#total')).to_have_text('6');page.wait_for_function('navigator.serviceWorker.controller !== null')
            ctx.set_offline(True);expect(page.locator('#connection')).to_contain_text('Sin conexión')
            def count(sku,n):
                c=page.locator(f'[data-sku="{sku}"]');c.locator('input').fill(str(n));c.locator('button').first.click()
            count('CAF-250',0);expect(page.locator('#pending')).to_have_text('1');count('TAZ-001',17);expect(page.locator('#pending')).to_have_text('2')
            page.reload();expect(page.locator('#pending')).to_have_text('2');expect(page.locator('[data-sku="CAF-250"] input')).to_have_value('0')
            op=page.evaluate("""async()=>{const d=await new Promise((res,rej)=>{const r=indexedDB.open('conteo-local',1);r.onsuccess=()=>res(r.result);r.onerror=rej});return await new Promise(res=>{const r=d.transaction('state').objectStore('state').get('data');r.onsuccess=()=>res(r.result.queue[0])})}""")
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            post(op);post(dict(id=str(uuid.uuid4()),sku='TAZ-001',quantity=19,base_version=0))
            ctx.set_offline(False);expect(page.locator('#pending')).to_have_text('0',timeout=15000);expect(page.locator('#conflicts')).to_have_text('1');expect(page.locator('[data-sku="TAZ-001"] .conflicttext')).to_contain_text('servidor 19')
            with sqlite3.connect(db) as c:
                assert c.execute("select quantity,version from items where sku='CAF-250'").fetchone()==(0,1)
                assert c.execute("select quantity,version from items where sku='TAZ-001'").fetchone()==(19,1)
                assert c.execute("select count(*) from history where id=?",(op['id'],)).fetchone()==(1,)
            page.reload();expect(page.locator('#conflicts')).to_have_text('1');expect(page.locator('#done')).to_have_text('2')
            ctx.set_offline(True);count('LIM-500',11);expect(page.locator('#pending')).to_have_text('1')
            page.set_viewport_size({'width':1440,'height':1050});page.screenshot(path='capturas/pantalla.jpg',type='jpeg',quality=90,full_page=True)
            assert not errors,errors
            browser.close()
        print('OK - offline real, recarga, cero, replay idempotente, conflicto, persistencia y móvil 375px')
    finally:server.shutdown();server.server_close()
