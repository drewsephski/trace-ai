const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9230');
  const page = browser.contexts()[0]?.pages()[0];
  await page.bringToFront();
  await page.waitForTimeout(500);
  console.log('url', page.url());

  const create = page.getByTestId('team-create-btn');
  await create.waitFor({ state: 'visible', timeout: 10000 });
  await create.click();

  const modal = page.locator('.arco-modal').first();
  await modal.waitFor({ state: 'visible', timeout: 10000 });
  console.log(
    'modal title',
    await modal
      .locator('.arco-modal-title')
      .textContent()
      .catch(() => '')
  );

  const ids = await page.$$eval('[data-testid]', (els) => [
    ...new Set(els.map((e) => e.getAttribute('data-testid')).filter(Boolean)),
  ]);
  console.log(
    'modal testids',
    JSON.stringify(
      ids.filter((id) => id.includes('team-') || id.includes('create-')),
      null,
      2
    )
  );

  const sample = await page.$$eval('input, [role="combobox"], [role="textbox"]', (els) =>
    els.slice(0, 20).map((el) => ({
      tag: el.tagName,
      role: el.getAttribute('role'),
      type: el.getAttribute('type'),
      testid: el.getAttribute('data-testid'),
      placeholder: el.getAttribute('placeholder'),
      value: el.value?.slice?.(0, 80),
    }))
  );
  console.log('input-like', JSON.stringify(sample, null, 2));

  await browser.close();
})();
