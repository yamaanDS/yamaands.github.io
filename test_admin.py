"""Start a server in the project root first: python -m http.server 8765
End-to-end test of the admin dashboard + public site against a mocked
Supabase (tests/mock-supabase.js). Run: python3 test_admin.py"""
import json, re, io, sys
from playwright.sync_api import sync_playwright
from PIL import Image

BASE = "http://localhost:8765"
import pathlib
HERE = pathlib.Path(__file__).parent
MOCK = (HERE / "mock-supabase.js").read_text()
CFG = 'window.PF_CONFIG={SUPABASE_URL:"https://mock.supabase.co",SUPABASE_ANON_KEY:"anon-key",MEDIA_BUCKET:"media"};'
buf = io.BytesIO(); Image.new("RGB", (2400, 1600), (200, 80, 30)).save(buf, "PNG"); BIG_PNG = buf.getvalue()
results = []; store = {}

def check(name, cond, extra=""):
    results.append((name, bool(cond)))
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra and not cond else ""))

def rest(route):
    req = route.request
    auth = req.headers.get("authorization", "")
    row = "draft" if "id=eq.draft" in req.url else "published"
    c = store.get("content", {})
    if row == "draft" and not auth.startswith("Bearer tok-"):
        return route.fulfill(status=200, json=[])
    r = c.get(row)
    route.fulfill(status=200, json=[{"data": r["data"], "updated_at": r.get("updated_at")}] if r else [])

def sync_store(page):
    store.update(json.loads(page.evaluate("localStorage.getItem('mockdb')") or "{}"))

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1366, "height": 900}, accept_downloads=True)
    ctx.route("**/js/config.js", lambda r: r.fulfill(body=CFG, content_type="application/javascript"))
    ctx.route("**/supabase-js@2/**", lambda r: r.fulfill(body=MOCK, content_type="application/javascript"))
    ctx.route("https://mock.supabase.co/storage/**", lambda r: r.fulfill(body=BIG_PNG, content_type="image/png"))
    ctx.route("https://mock.supabase.co/rest/v1/**", rest)
    errors = []
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())

    # ---------- login ----------
    page.goto(BASE + "/admin/"); page.wait_for_selector("#loginForm")
    check("login screen shown", page.is_visible("#loginForm"))
    page.fill("#loginEmail", "admin@x.com"); page.fill("#loginPassword", "wrong"); page.click("#loginBtn")
    page.wait_for_timeout(300)
    check("wrong password rejected", "Wrong email or password" in page.inner_text("#loginMsg"))
    page.fill("#loginEmail", "stranger@x.com"); page.fill("#loginPassword", "correct-horse"); page.click("#loginBtn")
    page.wait_for_timeout(400)
    check("non-admin account refused", "not allowed" in page.inner_text("#loginMsg"))
    page.fill("#loginEmail", "admin@x.com"); page.fill("#loginPassword", "correct-horse"); page.click("#loginBtn")
    page.wait_for_selector("#app:not([hidden])"); page.wait_for_selector(".card")
    check("admin logged in", "admin@x.com" in page.inner_text("#whoami"))
    check("first run imports site.js (unsaved)", "Unsaved" in page.inner_text("#statusText"))
    page.screenshot(path="/tmp/a_profile.png")

    # ---------- profile edit + save ----------
    page.get_by_label("Big name, line 2").fill("yamaan.")
    page.click("#saveBtn"); page.wait_for_timeout(400)
    check("draft saved", "not published" in page.inner_text("#statusText").lower() or "nothing published" in page.inner_text("#statusText").lower(), page.inner_text("#statusText"))

    # ---------- projects ----------
    page.click(".side-nav button:has-text('Projects')"); page.wait_for_selector(".item")
    n0 = page.locator(".list > .item").count()
    check("12 projects listed", n0 == 12, n0)
    stars0 = page.locator(".btn.star.on").count()
    page.locator(".list > .item").nth(5).locator(".btn.star").click()
    check("feature toggle", page.locator(".btn.star.on").count() == stars0 + 1)
    first_title = page.locator(".list > .item").nth(0).locator(".item-title strong").inner_text()
    page.locator(".list > .item").nth(0).get_by_label("Move down").click()
    check("reorder moves item down", page.locator(".list > .item").nth(1).locator(".item-title strong").inner_text() == first_title)
    # add new project, try to save empty -> blocked
    page.click("button:has-text('+ Add project')"); page.wait_for_selector(".item.open")
    page.click("#saveBtn"); page.wait_for_selector("#dlg[open]")
    check("empty required fields block save", "Title is required" in page.inner_text("#dlgBody"))
    page.click("#dlg button:has-text('OK')")
    form = page.locator(".item.open")
    form.get_by_label("Title").first.fill("Test Project From Admin")
    form.get_by_label("Short description").fill("Created by the automated test.")
    form.get_by_label("GitHub / external link").fill("javascript:alert(1)")
    page.click("#saveBtn"); page.wait_for_selector("#dlg[open]")
    check("javascript: link rejected", "must be a web link" in page.inner_text("#dlgBody"))
    page.click("#dlg button:has-text('OK')")
    form.get_by_label("GitHub / external link").fill("https://github.com/yamaanDS")
    # upload a big PNG -> resized to webp
    form.locator("input[type=file]").first.set_input_files({"name": "cover photo.png", "mimeType": "image/png", "buffer": BIG_PNG})
    page.wait_for_function("window.__lastUpload")
    up = page.evaluate("window.__lastUpload")
    check("image uploaded", up and up["path"].startswith("projects/"), up)
    check("big image converted to webp & shrunk", up["type"] == "image/webp" and up["size"] < len(BIG_PNG), up)
    page.wait_for_timeout(300)
    check("upload preview shown", form.locator(".media-prev img").count() >= 1)
    # wrong file type rejected
    form.locator("input[type=file]").first.set_input_files({"name": "x.exe", "mimeType": "application/x-msdownload", "buffer": b"MZ"})
    page.wait_for_timeout(400)
    check("wrong file type rejected", "isn't allowed" in page.inner_text("#toast"))
    # delete project #12 (last)
    last = page.locator(".list > .item").last
    del_title = last.locator(".item-title strong").inner_text()
    last.get_by_label("Delete").click(); page.wait_for_selector("#dlg[open]"); page.click("#dlg button:has-text('Delete')")
    page.wait_for_timeout(200)
    check("delete project", page.locator(".list > .item").count() == 12)
    page.click("#saveBtn"); page.wait_for_timeout(400)
    check("saved after project edits", not page.is_disabled("#saveBtn") is False or "Unsaved" not in page.inner_text("#statusText"))
    page.screenshot(path="/tmp/a_projects.png")

    # ---------- sections ----------
    page.click(".side-nav button:has-text('Sections & order')"); page.wait_for_selector(".item")
    skills = page.locator(".item", has_text="Skills").first
    skills.locator("input.switch").uncheck()
    page.click("button:has-text('+ Add custom section')"); page.wait_for_selector(".item.open")
    sec = page.locator(".item.open").first
    sec.get_by_label("Heading", exact=True).fill("Volunteering")
    sec.get_by_label("Text", exact=True).first.fill("Paragraph one.\n\nParagraph two.")
    sec.locator("button:has-text('+ Add card')").click()
    sec.locator(".item.open").get_by_label("Title").fill("Blood donation drive")
    page.click("#saveBtn"); page.wait_for_timeout(400)
    check("sections saved", "Unsaved" not in page.inner_text("#statusText"), page.inner_text("#statusText"))
    page.screenshot(path="/tmp/a_sections.png")

    # ---------- publish ----------
    page.click("#publishBtn"); page.wait_for_selector("#dlg[open]")
    page.fill("#dlg input", "test publish"); page.click("#dlg button:has-text('Publish now')")
    page.wait_for_timeout(500)
    check("published", "up to date" in page.inner_text("#statusText"), page.inner_text("#statusText"))
    page.click(".side-nav button:has-text('History & backup')"); page.wait_for_timeout(400)
    check("history shows version", "test publish" in page.inner_text("#panel"))
    with page.expect_download() as dl:
        page.click("button:has-text('Download backup')")
    bk = json.loads(open(dl.value.path()).read())
    check("backup download is full content", bk["profile"]["heroLine2"] == "yamaan." and len(bk["projects"]) == 12)
    page.click(".side-nav button:has-text('Media library')"); page.wait_for_timeout(500)
    check("media library lists upload", page.locator(".mtile").count() == 1 and "in use" in page.inner_text(".mtile"))
    page.screenshot(path="/tmp/a_media.png")
    sync_store(page)

    # ---------- public site shows published content ----------
    site = ctx.new_page(); site.on("pageerror", lambda e: errors.append("site: " + str(e)))
    site.goto(BASE + "/"); site.wait_for_selector(".hero-name"); site.wait_for_timeout(900)
    check("enter screen shown (music on)", site.is_visible(".enter-btn"))
    site.click(".enter-btn"); site.wait_for_timeout(900)
    check("music playing after Enter", site.evaluate("!__pfAudio.paused"))
    check("live site: hero edit visible", "yamaan." in site.inner_text(".hero-name"))
    check("live site: hidden section gone", site.locator("#skills").count() == 0)
    check("live site: custom section rendered", "Blood donation drive" in site.inner_text("body") and site.locator(".custom-body p").count() == 2)
    check("live site: new project present", "Test Project From Admin" in site.inner_text("#projects"))
    check("live site: deleted project gone", del_title not in site.inner_text("#projects"))
    check("live site: featured count", site.locator(".blog").count() == 5, site.locator(".blog").count())
    check("live site: uploaded image used", site.locator("img[src*='mock.supabase.co/storage']").count() >= 1)
    site.locator(".proj", has_text="Test Project From Admin").locator(".round-arrow").click()
    site.wait_for_selector(".modal.open")
    check("project modal opens with link", site.locator(".modal a:has-text('GitHub')").count() == 1)
    site.keyboard.press("Escape"); site.wait_for_timeout(400)
    check("modal closes with Escape", site.locator("#modal").is_hidden())

    # ---------- preview of unpublished draft ----------
    page.click(".side-nav button:has-text('Profile & hero')"); page.wait_for_selector(".card")
    page.get_by_label("Big name, line 1").fill("draftname")
    page.click("#saveBtn"); page.wait_for_timeout(400)
    sync_store(page)
    site.goto(BASE + "/?preview=1"); site.wait_for_selector(".hero-name"); site.wait_for_timeout(600)
    check("preview shows draft", "draftname" in site.inner_text(".hero-name"))
    check("preview banner shown", site.is_visible("#previewBar"))
    site.goto(BASE + "/"); site.wait_for_selector(".hero-name"); site.wait_for_timeout(600)
    check("visitors still see published", "draftname" not in site.inner_text(".hero-name"))

    # ---------- editor role ----------
    page.evaluate("localStorage.removeItem('mock-session')"); page.goto(BASE + "/admin/")
    page.fill("#loginEmail", "editor@x.com"); page.fill("#loginPassword", "correct-horse"); page.click("#loginBtn")
    page.wait_for_selector("#app:not([hidden])"); page.wait_for_timeout(400)
    check("editor cannot see Publish", page.locator("#publishBtn").is_hidden())
    page.set_viewport_size({"width": 390, "height": 844}); page.wait_for_timeout(300)
    page.screenshot(path="/tmp/a_mobile.png")
    page.click("#menuBtn"); page.wait_for_timeout(400); page.click("#logoutBtn"); page.wait_for_timeout(300)
    check("sign out returns to login", page.is_visible("#loginForm"))

    # ---------- unconfigured backend ----------
    p2 = b.new_page(); p2.goto(BASE + "/admin/"); p2.wait_for_timeout(500)
    check("unconfigured: setup screen", p2.is_visible("#setupScreen"))
    p2.goto(BASE + "/"); p2.wait_for_selector(".hero-name")
    check("unconfigured: site falls back to site.js", "Samieyul" in p2.inner_text(".hero-name"))

    check("no JavaScript errors", not errors, errors)
    b.close()

ok = sum(r[1] for r in results)
print(f"\n{ok}/{len(results)} checks passed")
sys.exit(0 if ok == len(results) else 1)
