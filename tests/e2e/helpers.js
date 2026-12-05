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

// Sidebar groups fold (V4 UI pass): open the group that holds a link, then click it.
export async function navTo(page, href) {
  await page.evaluate((h) => {
    const a = document.querySelector(`.sidebar a[href="${h}"]`);
    const items = a?.closest('.nav-items');
    if (items?.hidden) items.parentElement.querySelector('.nav-group-label').click();
  }, href);
  await page.click(`.sidebar a[href="${href}"]`);
}
