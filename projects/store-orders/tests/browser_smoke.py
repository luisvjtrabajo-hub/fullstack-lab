"""QA de navegador opcional; requiere Playwright y Chromium local."""
from pathlib import Path
import os, subprocess, tempfile, socket, time, urllib.request
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as tmp:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    base = f"http://127.0.0.1:{port}"
    process = subprocess.Popen(["node", "backend/server.js"], cwd=root,
        env={**os.environ, "PORT": str(port), "DB_PATH": str(Path(tmp) / "qa.sqlite")})
    try:
        for _ in range(60):
            try:
                urllib.request.urlopen(base + "/api/catalog", timeout=1).close()
                break
            except OSError:
                time.sleep(.15)
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None,
                headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--single-process","--no-zygote"])
            page=browser.new_page(viewport={"width":1440,"height":1040},device_scale_factor=1)
            errors=[]
            page.on("pageerror",lambda e: errors.append(str(e)))
            page.goto(base)
            expect(page.get_by_text("Mochila urbana",exact=True)).to_be_visible()
            page.get_by_role("button",name="Hogar",exact=True).click()
            expect(page.get_by_text("Mochila urbana",exact=True)).to_have_count(0)
            page.get_by_role("button",name="Todos",exact=True).click()
            page.get_by_label("Variante Mochila urbana").select_option("2")
            page.get_by_role("button",name="Agregar Mochila urbana").click()
            page.get_by_role("button",name="Agregar Botella térmica").click()
            page.get_by_role("button",name="Aumentar Mochila urbana Arena").click()
            expect(page.locator(".total strong")).to_have_text("S/ 199.70")
            if os.getenv("CAPTURE")=="1":
                page.screenshot(path=str(root/"capturas/pantalla.jpg"),type="jpeg",quality=92,full_page=True)
            page.get_by_role("button",name="Confirmar pedido").click()
            expect(page.get_by_text("Pedido #0001",exact=True)).to_be_visible()
            expect(page.locator(".badge")).to_have_text("reservado")
            page.reload()
            page.get_by_role("button",name="Pedidos").click()
            expect(page.locator(".badge")).to_have_text("reservado")
            page.get_by_role("button",name="Cancelar pedido").click()
            expect(page.locator(".badge")).to_have_text("cancelado")
            page.get_by_text("Ver bitácora (2)").click()
            expect(page.get_by_text("Cancelación; stock liberado",exact=False)).to_be_visible()
            page.get_by_role("button",name="Catálogo",exact=True).click()
            page.get_by_label("Variante Mochila urbana").select_option("2")
            expect(page.get_by_label("Variante Mochila urbana").locator("option:checked")).to_have_text("Arena · 3 un.")
            page.set_viewport_size({"width":375,"height":812})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            page.get_by_role("button",name="Pedidos").click()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert not errors, errors
            browser.close()
            print("PASS: catálogo, variantes, carrito, reserva, recarga, cancelación, reposición y bitácora; móvil 375 px, sin errores JS.")
    finally:
        process.terminate()
        process.wait(timeout=5)
