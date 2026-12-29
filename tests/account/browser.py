"""Run from a clean checkout after npm ci. Uses two regular temporary Chromium profiles."""
import os
import re
from tempfile import TemporaryDirectory
from threading import Thread
from playwright.sync_api import expect, sync_playwright
from fixture import Service
from resume_fixture import resume_docx

A, B = "a@example.test", "b@example.test"
PASSWORD, NEW = "fixture-pass-123", "fixture-new-456"


def passed(message):
    print("PASS", message, flush=True)


def sign_in(page, email, password=PASSWORD):
    page.get_by_label("Email", exact=True).fill(email)
    page.get_by_label("Password", exact=True).fill(password)
    page.get_by_role("button", name="Sign in", exact=True).click()


def status(page, text):
    expect(page.locator("#status")).to_contain_text(text, timeout=12000)


def launch(driver, directory, width, height):
    return driver.chromium.launch_persistent_context(directory,
        executable_path=os.getenv("CHROMIUM_PATH", "/usr/bin/chromium"), headless=True,
        viewport={"width": width, "height": height},
        args=["--no-sandbox", "--disable-dev-shm-usage", "--no-zygote", "--disable-gpu"])


def dismiss_invitation(page):
    # New customers are offered the questionnaire once.
    later = page.get_by_role("button", name="Not now", exact=True)
    expect(later).to_be_visible(timeout=12000)
    later.click()


def edit_workspace(page):
    menu = page.locator(".customer-menu")
    expect(menu).to_be_visible()
    menu.locator("summary").click()
    menu.get_by_role("link", name="My workspace").click()
    status(page, "Your saved workspace")


def layout(page, width):
    assert page.evaluate("innerWidth") == width
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def run():
    service = Service()
    Thread(target=service.serve_forever, daemon=True).start()
    service.signup(B, PASSWORD)
    service.confirmed.add(B)
    base = service.url + "/account/"
    try:
        with TemporaryDirectory() as d1, TemporaryDirectory() as d2, sync_playwright() as p:
            desktop = launch(p, d1, 1440, 900)
            mobile = launch(p, d2, 390, 844)
            print("Browser", desktop.pages[0].evaluate("navigator.userAgent"), flush=True)
            page, phone = desktop.pages[0], mobile.pages[0]
            # Keep the test entirely within the synthetic service, including the demo's optional fonts.
            for context in (desktop, mobile):
                context.route(re.compile(r"^https?://(?!" + re.escape(service.url.split("//")[1]) + r"/)"), lambda r: r.abort())
            page.goto(service.url + '/demo/')
            page.get_by_role("button", name="Explore as Alex").click()
            # The demo chooser persists the profile on onboarding. Plant a distinct old progress value as well.
            demo_key = "hydra-stack-demo-v1:alex"
            demo_record = '{"profile":{"id":"alex"},"leads":{},"drafts":{"fixture":"demo-only-marker"}}'
            page.evaluate("([k,v]) => localStorage.setItem(k,v)", [demo_key, demo_record])
            page.goto(service.url)
            page.get_by_role("link", name="Start your workspace", exact=True).first.click()
            status(page, "Create your account")
            layout(page, 1440)
            assert page.get_by_label("Password", exact=True).get_attribute("autocomplete") == "new-password"
            assert page.get_by_label("Password", exact=True).get_attribute("minlength") == "8"
            passed("business homepage → signup, 1440 × 900, no horizontal overflow")
            page.get_by_label("Email", exact=True).fill(A)
            page.get_by_label("Password", exact=True).fill(PASSWORD)
            page.get_by_role("button", name="Sign up", exact=True).click()
            status(page, "Check your email")
            assert not page.locator("#workspace").is_visible() and not service.rows
            passed("signup pending confirmation, no workspace created")
            link = base + "#type=email&token_hash=" + service.links["email"][1]
            page.goto(link)
            page.get_by_role("button", name="Continue from email").click()
            status(page, "workspace is empty")
            assert not service.rows and page.get_by_label("Career goal").input_value() == ""
            page.get_by_label("Your name").fill("Jacqueathon")
            page.get_by_label("Career goal").fill("A career goal")
            page.get_by_label("Career focus").select_option(label="Marketing & growth")
            page.get_by_label("Skills (comma separated)").fill("Marketing, Campaigns")
            page.get_by_label("Preferred location").select_option(label="Orange County")
            page.get_by_label("Graduation month (optional)").fill("2027-08")
            page.get_by_label("Next step").fill("A next step")
            assert page.get_by_label("Upload Resume").get_attribute("required") is not None
            page.get_by_role("button", name="Save workspace").click()
            assert not service.rows and not service.insights
            page.get_by_label("Upload Resume").set_input_files(
                {"name": "notes.txt", "mimeType": "text/plain", "buffer": b"plain text"})
            expect(page.locator("#resume-note")).to_contain_text("PDF or Word")
            page.get_by_label("Upload Resume").set_input_files(
                {"name": "resume.docx", "mimeType": "application/octet-stream", "buffer": resume_docx()})
            expect(page.locator("#resume-note")).to_contain_text("resume.docx is ready")
            page.get_by_role("button", name="Save workspace").click()
            dismiss_invitation(page)
            insight = service.insights[service.users[A]["id"]]
            assert insight["years_experience"] == 3 and insight["top_industry"] == "Consumer & retail", insight
            assert insight["current_location"] == "Irvine, CA" and insight["industry_history"][0]["relevance"] == "transferable"
            passed("a new account needs a resume; its details were saved with the account")
            expect(page.locator(".home-jobs")).to_contain_text("Assistant Brand Manager")
            edit_workspace(page)
            expect(page.locator("#back-home")).to_be_hidden()
            page.get_by_role("link", name="Back to dashboard").click()
            expect(page).to_have_url(base)
            expect(page.locator(".customer-menu summary")).to_contain_text("Jacqueathon")
            expect(page.locator("#credentials")).to_be_hidden()
            edit_workspace(page)
            passed("workspace return link preserved the signed-in account")
            page.reload()
            status(page, "Your saved workspace")
            expect(page.get_by_label("Next step")).to_have_value("A next step")
            expect(page.get_by_label("Skills (comma separated)")).to_have_value("Marketing, Campaigns")
            passed("confirmed signup opened onboarding and the first save opened the dashboard")
            phone.goto(service.url)
            phone.get_by_role("link", name="Sign in", exact=True).first.click()
            sign_in(phone, A, "wrong-password")
            status(phone, "Request unsuccessful")
            expect(phone.locator("#dashboard")).to_be_hidden()
            sign_in(phone, A)
            summary = phone.locator(".customer-menu summary")
            expect(summary).to_contain_text("Jacqueathon")
            expect(phone.locator("#main")).to_contain_text("A career goal")
            expect(phone.locator(".home-jobs")).to_contain_text("Assistant Brand Manager")
            layout(phone, 390)
            summary.click()
            phone.get_by_role("link", name="Account settings").click()
            expect(phone.locator("#identity")).to_have_text(A)
            phone.locator("#settings-reset").click()
            status(phone, "Check your email")
            phone.get_by_role("link", name="Back to dashboard").click()
            summary.click()
            phone.locator(".customer-menu").get_by_role("button", name="Sign out").click()
            expect(phone.locator("#credentials")).to_be_visible()
            sign_in(phone, A)
            edit_workspace(phone)
            expect(phone.get_by_label("Career goal")).to_have_value("A career goal")
            expect(phone.get_by_label("Career focus")).to_have_value("Marketing & growth")
            expect(phone.get_by_label("Skills (comma separated)")).to_have_value("Marketing, Campaigns")
            layout(phone, 390)
            passed("mobile 390 × 844, independent browser profile restored A, no horizontal overflow")
            phone.get_by_label("Your name").fill("Jacqueathon Tan")
            phone.get_by_label("Next step").fill("phone edit")
            phone.get_by_role("button", name="Save workspace").click()
            edit_workspace(phone)
            page.get_by_label("Next step").fill("stale desktop edit")
            page.get_by_role("button", name="Save workspace").click()
            status(page, "Save unconfirmed")
            expect(page.get_by_label("Next step")).to_have_value("stale desktop edit")
            page.once("dialog", lambda dialog: dialog.accept())
            page.get_by_role("button", name="Reload saved workspace").click()
            expect(page.get_by_label("Next step")).to_have_value("phone edit")
            passed("two-device conflict preserved remote value and retained draft until explicit discard")
            service.fail_read = True
            writes = service.writes
            page.reload()
            status(page, "Could not load")
            assert not page.locator("#workspace").is_visible() and service.writes == writes
            service.fail_read = False
            page.get_by_role("button", name="Reload saved workspace").click()
            status(page, "Your saved workspace")
            page.get_by_label("Next step").fill("retry my draft")
            # Drop only the mutation at the transport boundary.
            page.route("**/rest/v1/customer_workspaces*", lambda r: r.abort("failed"))
            page.get_by_role("button", name="Save workspace").click()
            status(page, "Save unconfirmed")
            expect(page.get_by_label("Next step")).to_have_value("retry my draft")
            assert service.writes == writes
            page.unroute("**/rest/v1/customer_workspaces*")
            page.get_by_role("button", name="Save workspace").click()
            edit_workspace(page)
            passed("failed load blocked writes; disconnected save retained draft and explicit retry succeeded")
            service.hold = "PATCH"
            page.get_by_label("Next step").fill("A delayed save")
            page.get_by_role("button", name="Save workspace").click()
            assert service.started.wait(5)
            page.get_by_role("button", name="Sign out").click()
            expect(page.locator("#credentials")).to_be_visible()
            sign_in(page, B)
            status(page, "workspace is empty")
            with page.expect_request_finished(lambda r: r.method == "PATCH"):
                service.release.set()
            page.evaluate("new Promise(done => setTimeout(done, 0))")
            expect(page.get_by_label("Next step")).to_have_value("")
            status(page, "workspace is empty")
            assert service.users[B]["id"] not in service.rows
            passed("late A write response after B sign-in left B blank; A write used A's token")
            service.release.clear()
            service.started.clear()
            service.hold = "GET"
            other = desktop.new_page()
            other.goto(base + "?view=workspace")
            assert service.started.wait(5)
            page.get_by_role("button", name="Sign out").click()
            expect(other.locator("#credentials")).to_be_visible()
            sign_in(page, A)
            status(other, "Your saved workspace")
            with other.expect_request_finished(lambda r: "/rest/v1/" in r.url):
                service.release.set()
            other.evaluate("new Promise(done => setTimeout(done, 0))")
            expect(other.get_by_label("Next step")).to_have_value("A delayed save")
            passed("cross-tab sign-out and reauthentication discarded a delayed B read")
            other.close()
            service.fail_logout = True
            page.get_by_role("button", name="Sign out").click()
            status(page, "could not confirm session revocation")
            assert not page.locator("#workspace").is_visible()
            service.fail_logout = False
            expect(page.locator("#credentials")).to_be_visible()
            page.reload()
            expect(page.locator("#credentials")).to_be_visible()
            assert page.evaluate("(k)=>localStorage.getItem(k)", demo_key) == demo_record
            passed("failed server revocation reported; reload stayed signed out locally; demo bytes unchanged")
            page.get_by_label("Email", exact=True).fill(A)
            page.get_by_role("button", name="Send password reset email").click()
            status(page, "password reset email")
            link = base + "#type=recovery&token_hash=" + service.links["recovery"][1]
            # B's persisted session shares this browser with A's email link.
            sign_in(page, B)
            status(page, "workspace is empty")
            recover = desktop.new_page()
            recover.goto(link)
            recover.get_by_role("button", name="Continue from email").click()
            recover.get_by_label("New password").fill(NEW)
            recover.get_by_role("button", name="Update password").click()
            status(recover, "Password updated")
            assert service.passwords[B] == PASSWORD and service.passwords[A] == NEW
            recover.goto(base)
            status(recover, "workspace is empty")
            expect(recover.locator("#identity")).to_have_text(B)
            recover.goto(link)
            recover.get_by_role("button", name="Continue from email").click()
            status(recover, "could not be verified")
            passed("A recovery changed A only while B remained signed in; reused email link rejected")
            recover.close()
            page.get_by_role("button", name="Sign out").click()
            expect(page.locator("#credentials")).to_be_visible()
            service.lifetime = 70
            sign_in(page, A, NEW)
            status(page, "Your saved workspace")
            refreshed = service.refreshes
            service.lifetime = 3600
            page.reload()
            status(page, "Your saved workspace")
            assert service.refreshes > refreshed
            expect(page.get_by_label("Next step")).to_have_value("A delayed save")
            passed("SDK rotated a near-expiry session and restored the same account")
            service.reject_session = True
            page.get_by_label("Next step").fill("rejected edit")
            page.get_by_role("button", name="Save workspace").click()
            status(page, "service rejected this session")
            assert not page.locator("#workspace").is_visible()
            assert service.rows[service.users[A]["id"]]["next_step"] == "A delayed save"
            service.reject_session = False
            page.get_by_role("button", name="Sign out").click()
            expect(page.locator("#credentials")).to_be_visible()
            passed("server-rejected session locked the editor and preserved remote data")
            service.lifetime = 5
            sign_in(page, A, NEW)
            status(page, "Your saved workspace")
            status(page, "session expired")
            assert not page.locator("#workspace").is_visible()
            assert page.locator("#identity").text_content() == ""
            passed("new password worked; expiry cleared identity, fields and write controls")
            phone.route("**/account/config.mjs", lambda r: r.fulfill(
                content_type="text/javascript", body="export const projectUrl='', publicKey='';"))
            phone.reload()
            expect(phone.locator("#account-title")).to_contain_text("Accounts are unavailable here")
            phone.get_by_role("link", name="Explore the interactive demo").click()
            expect(phone.get_by_role("button", name="Explore as Alex")).to_be_visible()
            passed("unconfigured customer route closed safely; original demo remained accessible")
            mobile.close()
            desktop.close()
    finally:
        service.release.set()
        service.shutdown()
        service.server_close()
        service.assets.cleanup()


if __name__ == "__main__":
    run()
