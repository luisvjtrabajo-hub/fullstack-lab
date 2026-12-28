"""Prueba de navegador opcional; instala Playwright y Chromium por separado."""
from check import Server, ROOT
from playwright.sync_api import sync_playwright
import os, tempfile, pathlib
with tempfile.TemporaryDirectory() as tmp:
    server=Server(pathlib.Path(tmp)/"demo.json")
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--single-process","--no-zygote"])
            page=browser.new_page(viewport={"width":1440,"height":1000})
            errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(server.url);page.get_by_text("Reposición de material de empaque").first.wait_for()
            page.locator("#new").click()
            page.locator("[name=area]").fill("Compras")
            page.locator("[name=motivo]").fill("Prueba de insumos")
            page.locator(".concept").fill("Cable HDMI")
            page.locator(".qty").fill("3")
            page.locator(".price").fill("10.51")
            page.get_by_role("button",name="Guardar borrador").click()
            page.get_by_role("heading",name="Prueba de insumos").wait_for()
            assert "31.53" in page.locator(".total").inner_text() or "31,53" in page.locator(".total").inner_text()
            page.get_by_role("button",name="Enviar a revisión").click()
            page.locator("#detail .tag").get_by_text("Pendiente").wait_for()
            page.locator("#role").select_option("Aprobador")
            page.locator("#comment").fill("Presupuesto verificado")
            page.get_by_role("button",name="Aprobar",exact=True).click()
            page.locator("#detail .tag").get_by_text("Aprobada").wait_for()
            page.reload()
            page.get_by_role("button",name="Prueba de insumos").click()
            page.locator("#detail .tag").get_by_text("Aprobada").wait_for()
            assert "Presupuesto verificado" in page.locator(".timeline").inner_text()
            page.locator("#filter").select_option("Aprobada");assert page.locator("#list .item").count()==2
            page.locator("#filter").select_option("Todas")
            page.set_viewport_size({"width":375,"height":812})
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            page.set_viewport_size({"width":1440,"height":1000})
            page.get_by_role("button",name="Reposición de material de empaque").click()
            page.locator("#detail .tag").get_by_text("Pendiente").wait_for()
            page.locator("#role").select_option("Aprobador")
            page.screenshot(path=str(ROOT/"capturas/pantalla.jpg"),type="jpeg",quality=86,full_page=True)
            assert not errors,errors
            browser.close()
            print("OK: creación, envío, aprobación, persistencia, filtros, ancho 375 px, sin errores JS")
    finally: server.close()
