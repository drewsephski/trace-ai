const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9230');
  const page = browser.contexts()[0]?.pages()[0];
  if (!page) throw new Error('no page');
  await page.bringToFront();
  await page.waitForLoadState('domcontentloaded', { timeout: 30000 });
  console.log('url', page.url());
  const testids = await page.$$eval('[data-testid]', (els) => [
    ...new Set(els.map((e) => e.getAttribute('data-testid')).filter(Boolean)),
  ]);
  console.log('testids', JSON.stringify(testids.slice(0, 400), null, 2));
  const roles = await page.$$eval('[data-role]', (els) => [
    ...new Set(els.map((e) => e.getAttribute('data-role')).filter(Boolean)),
  ]);
  console.log('roles', JSON.stringify(roles, null, 2));
  const h1 = await page.$$eval('h1, h2, .arco-tabs-nav-text, [aria-label]', (els) =>
    els.slice(0, 120).map((el) => ({
      tag: el.tagName,
      text: (el.textContent || '').trim().slice(0, 160),
      aria: el.getAttribute('aria-label'),
    }))
  );
  console.log('h/aria sample', JSON.stringify(h1.slice(0, 80), null, 2));

  const buttons = await page.$$eval('button', (els) =>
    els.slice(0, 200).map((el) => ({ text: (el.textContent || '').trim(), testid: el.getAttribute('data-testid') }))
  );
  console.log('button sample', JSON.stringify(buttons, null, 2));
  await browser.close();
})();
