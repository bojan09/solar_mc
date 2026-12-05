// Shared browser-test helpers: tests sign in through the real sign-in screen, like a user.
export const DEMO_PIN = '1234';

// Stored language preference (what a user's earlier choice leaves behind). Pass null to keep the Macedonian default.
export async function prepareContext(ctx, lang = 'en') {
  if (!lang) return;
  await ctx.addInitScript((l) => {
    try { if (!localStorage.getItem('solar-om.prefs')) localStorage.setItem('solar-om.prefs', JSON.stringify({ lang: l })); } catch { /* ignore */ }
  }, lang);
}

export async function signIn(page, userId = 'usr_admin', pin = DEMO_PIN) {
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
  await page.evaluate((sel) => { const el = document.querySelector(sel); const d = el?.closest('details'); if (d && !d.open) d.open = true; }, selector);
  await page.click(selector);
}
