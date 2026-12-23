"""Run against the local dist directory. Stub the API and never send live enquiries."""
import json
import re
import urllib.parse as url
import xml.etree.ElementTree as ET
from pathlib import Path
from playwright.sync_api import sync_playwright

base = "http://127.0.0.1:8080"
site = "https://www.jeepinnacle.com"
dist = Path("dist")
pages = [url.urlsplit(loc.text).path for loc in ET.parse(dist / "sitemap.xml").findall(".//{*}loc")]
assert len(pages) == len(set(pages)) == 7
for path in pages:
    source = (dist / path.strip("/") / "index.html").read_text()
    assert source.count("<h1") == 1
    assert f'rel="canonical" href="{site}{path}"' in source
    entities = re.findall(r'<script type="application/ld[+]json">(.*?)</script>', source, re.S)
    assert entities
    for data in entities:
        assert json.loads(data)["@type"]
    for link in re.findall(r'(?:href|src)="([^"]+)"', source):
        target = url.urlsplit(url.urljoin(site + path, link))
        if target.netloc != "www.jeepinnacle.com":
            continue
        asset = dist / target.path.lstrip("/")
        if target.path.endswith("/"):
            asset = asset / "index.html"
        assert asset.is_file(), (path, link)
        if target.fragment:
            assert f'id="{target.fragment}"' in asset.read_text(), (path, link)
print("Checked links, anchors, canonical URLs and structured data.")

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    page = browser.new_page()
    page.set_default_timeout(5000)
    errors, sent = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("https://**", lambda route: route.abort())
    page.route("**/api/tests", lambda route: route.fulfill(json=[]))
    for width in (320, 390, 900, 1366):
        page.set_viewport_size({"width": width, "height": 844})
        for path in pages + ["/test/", "/admin/"]:
            assert page.goto(base + path).ok
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), (width, path)
        page.goto(base + "/test/")
        page.get_by_text("No timed test", exact=False).wait_for()
        assert not page.locator("#start").is_visible()

    def capture(route):
        sent.append(route.request.post_data_json)
        route.fulfill(status=201, json={"saved": True})

    page.route("**/api/inquiries", capture)
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(base + "/?utm_source=parents&utm_campaign=sample&extra=private")
    page.locator("[data-answer=right]").click()
    assert "Correct" in page.locator(".feedback").inner_text()
    page.locator(".track").nth(2).click()
    assert "utm_source=parents" in page.url and "extra" not in page.url
    page.locator(".outline").click()
    form = page.locator("#demo-form")
    assert form.locator("select").input_value() == "Class 12 Physics"
    form.locator("[name=phone]").fill("+44 7700 900123")
    form.locator("button").click()
    assert not sent and form.locator("input[type=checkbox]:invalid").count()
    form.locator("[name=consent]").check()
    form.locator("button").click()
    page.get_by_text("Request saved.", exact=False).wait_for()
    assert sent[0]["source"] == "parents" and sent[0]["payload"]["campaign"] == "sample"
    page.route("**/api/inquiries", lambda r: r.fulfill(status=500, json={"error": "down"}))
    form.locator("select").select_option(label="JEE Maths")
    form.locator("[name=phone]").fill("9999999999")
    form.locator("[name=consent]").check()
    form.locator("button").click()
    form.locator(".error").wait_for()
    assert form.locator("[name=phone]").input_value() == "9999999999"
    sample = [{"slug": "x", "title": "Sample", "duration_minutes": 5}]
    page.route("**/api/tests", lambda route: route.fulfill(json=sample))
    page.goto(base + "/test/")
    page.locator("#begin:enabled").wait_for()
    assert not page.locator("#alternative").is_visible()
    page.route("**/api/tests", lambda route: route.fulfill(status=500, json={"error": "down"}))
    page.reload()
    page.get_by_text("could not load", exact=False).wait_for()
    assert not page.locator("#start").is_visible()
    assert not errors, errors
    print("Desktop, mobile, consent, enquiry payloads, failure recovery and test availability passed.")
    browser.close()
