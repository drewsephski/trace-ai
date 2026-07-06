const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9230');
  const page = browser.contexts()[0]?.pages()[0];
  await page.bringToFront();
  await page.waitForTimeout(300);

  const create = page.getByTestId('team-create-btn');
  await create.click();
  await page.locator('.arco-modal').first().waitFor({ state: 'visible', timeout: 10000 });

  const leaders = await page.$$eval('[data-testid^="team-create-agent-option-"]', (els) =>
    els.map((el) => ({ id: el.getAttribute('data-testid'), text: (el.textContent || '').trim().replace(/\s+/g, ' ') }))
  );
  console.log('option count', leaders.length);
  console.log(JSON.stringify(leaders.slice(0, 80), null, 2));

  const createBtnText = await page.locator('.arco-modal button:has-text("Create Team")').first().innerText();
  console.log('create text', createBtnText);

  const disabled = await page.locator('.arco-modal button:has-text("Create Team")').first().isDisabled();
  console.log('disabled?', disabled);
  await browser.close();
})();
