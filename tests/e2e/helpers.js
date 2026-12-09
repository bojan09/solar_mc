// Shared browser-test helpers: tests sign in through the real sign-in screen, like a user.
export const DEMO_PIN = '1234';

// Stored language preference (what a user's earlier choice leaves behind). Pass null to keep the Macedonian default.
// Map images (V5.3 plant map) come from an outside tile server; tests answer them with an empty image.
const BLANK_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
export async function prepareContext(ctx, lang = 'en') {
  await ctx.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: BLANK_PNG }));
  if (!lang) return;
  await ctx.addInitScript((l) => {
    try { if (!localStorage.getItem('solar-om.prefs')) localStorage.setItem('solar-om.prefs', JSON.stringify({ lang: l })); } catch { /* ignore */ }
  }, lang);
}

// Opens the sign-in screen and its "Another account" form (name + PIN).
export async function openSignin(page) {
  await page.waitForSelector('.landing, .signin', { timeout: 30000 });
  if (!(await page.locator('.signin').count())) { await page.evaluate(() => { location.hash = '#/signin'; }); await page.waitForSelector('.signin'); }
  await page.evaluate(() => { const d = document.querySelector('details.signin-other'); if (d) d.open = true; });
  await page.waitForSelector('form[data-submit="login"]', { timeout: 30000 });
}

export async function signIn(page, userId = 'usr_admin', pin = DEMO_PIN) {
  // V5.1: the landing page links to the sign-in screen; any account is in "Another account".
  await page.waitForSelector('.landing, .signin', { timeout: 30000 });
  if (!(await page.locator('.signin').count())) { await page.evaluate(() => { location.hash = '#/signin'; }); await page.waitForSelector('.signin'); }
  await page.evaluate(() => { const d = document.querySelector('details.signin-other'); if (d) d.open = true; });
  await page.waitForSelector('form[data-submit="login"]', { timeout: 30000 });
  await page.selectOption('#login-user', userId);
  await page.fill('#login-pin', pin);
  await page.click('form[data-submit="login"] button[type="submit"]');
  await page.waitForSelector('.userbtn', { timeout: 30000 });
}

export async function switchUser(page, userId, name) {
  await page.click('[data-menu="user"]');
  await page.click('[data-action="signOut"]');
  await signIn(page, userId);
  if (name) await page.waitForSelector(`.userbtn:has-text("${name}")`);
}

// V5 navigation: sidebar areas fold; administration lives in the user menu (#/admin), help items in the help menu.
// Opens whatever holds the link the way a person would, then clicks it.
export async function navTo(page, href) {
  const inSidebar = await page.evaluate((h) => {
    const a = document.querySelector(`.sidebar a[href="${h}"]`);
    if (!a) return false;
    const items = a.closest('.nav-items');
    if (items?.hidden) items.parentElement.querySelector('.nav-group-label').click();
    return true;
  }, href);
  if (inSidebar) { await page.click(`.sidebar a[href="${href}"]`); return; }
  const inHelp = await page.locator(`#menu-help a[href="${href}"]`).count();
  if (inHelp) { await page.click('[data-menu="help"]'); await page.click(`#menu-help a[href="${href}"]`); return; }
  await page.click('[data-menu="user"]');
  await page.click('#menu-user a[href="#/admin"]');
  await page.click(`.hub-card[href="${href}"]`);
}

// V5 detail template: secondary page actions sit in a "More actions" menu. Opens it when needed, then clicks.
export async function act(page, selector) {
  const loc = page.locator(selector).first();
  await loc.evaluate((el) => { const d = el.closest('details'); if (d && !d.open) d.open = true; });
  await loc.click();
}
