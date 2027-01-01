import {resolve, sep} from 'node:path';
import {pathToFileURL} from 'node:url';

const {PLAYWRIGHT_MODULE_URL, PLAYWRIGHT_CHANNEL} = process.env;
const {chromium} = await import(PLAYWRIGHT_MODULE_URL ? pathToFileURL(PLAYWRIGHT_MODULE_URL).href : 'playwright');
const root = resolve(import.meta.dirname, '../../dist');

export const launchBrowser = () => chromium.launch({headless: true, channel: PLAYWRIGHT_CHANNEL, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH});

export async function serveDashboard(context, origin, setup, json = {}) {
  const entry = app => `
    import {mountCustomer} from '${app}';
    document.querySelector('#account-panel').hidden = true;
    document.querySelector('#dashboard').hidden = false;
    document.querySelector('link[href="/account/account.css"]').disabled = true;
    for (const sheet of document.querySelectorAll('[data-dashboard-style]')) sheet.media = 'all';
    ${setup}`;
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
    if (Object.hasOwn(json, url.pathname)) return route.fulfill({json: json[url.pathname]});
    if (url.pathname === '/account/config.mjs') return route.fulfill({
      body: "export const projectUrl=location.origin, publicKey='sb_publishable_fixture';",
      contentType: 'text/javascript'
    });
    // Exercise the same dashboard module that the source or built account page loads.
    if (url.pathname === '/account/account.mjs' || url.pathname === '/account/account.bundle.mjs') {
      const app = url.pathname.endsWith('.bundle.mjs') ? '/app.bundle.mjs' : '/app.mjs';
      return route.fulfill({body: entry(app), contentType: 'text/javascript'});
    }
    const path = resolve(root, '.' + url.pathname);
    if (!path.startsWith(root + sep)) return route.abort();
    try {
      await route.fulfill({path, ...(path.endsWith('.mjs') ? {contentType: 'text/javascript'} : {})});
    } catch {
      await route.abort();
    }
  });
}
