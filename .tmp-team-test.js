const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9230');
  const context = browser.contexts()[0] || (await browser.newContext());
  const page = context.pages()[0];
  const log = (...args) => console.log(...args);

  await page.bringToFront();
  await page.waitForLoadState('networkidle', { timeout: 30000 });

  const btn = page.getByTestId('guid-create-team-button');
  await btn.waitFor({ state: 'visible', timeout: 30000 });
  await btn.click();

  const modal = page.locator('.arco-modal').first();
  await modal.waitFor({ state: 'visible', timeout: 30000 });
  log('Modal opened', await modal.locator('.arco-modal-title').textContent());

  const leaderSearch = page.getByTestId('team-create-leader-search');
  await leaderSearch.waitFor({ state: 'visible', timeout: 10000 });
  await leaderSearch.fill('Codex');
  await leaderSearch.press('Enter');

  const leaderOption = page.locator('[data-testid^="team-create-agent-option-"]', { hasText: /Codex/i }).first();
  await leaderOption.waitFor({ state: 'visible', timeout: 12000 });
  log('Leader option', await leaderOption.getAttribute('data-testid'), await leaderOption.textContent());
  await leaderOption.click();

  const createBtn = modal.locator('button:has-text("Create Team")');
  await createBtn.waitFor({ state: 'visible', timeout: 12000 });
  log('Create enabled', await createBtn.isEnabled());
  await createBtn.click();

  await page.waitForTimeout(1000);

  const leaderStream = page.locator('[data-role="leader"]').locator('[data-role="stream"]');
  const memberStreams = page.locator('[data-role="member"]').locator('[data-role="stream"]');

  await leaderStream
    .first()
    .waitFor({ state: 'visible', timeout: 30000 })
    .catch(() => {});
  const leaderStreamCount = await leaderStream.count();
  const memberStreamCount = await memberStreams.count();
  log('stream sections', { leaderStreamCount, memberStreamCount });

  const leadScroller = leaderStream.locator('[data-testid*="message-list-scroller"]');
  const memScroller = memberStreams.locator('[data-testid*="message-list-scroller"]');
  const lCount = await leadScroller.count();
  const mCount = await memScroller.count();
  log('stream scrollers', { lCount, mCount });

  const allTestIds = await page.$$eval('[data-testid]', (els) =>
    Array.from(new Set(els.map((el) => el.getAttribute('data-testid')).filter(Boolean))).slice(0, 400)
  );
  log('testid sample', allTestIds);

  if (lCount === 0 && mCount === 0) {
    log('No message scrollers found; dumping key nodes');
    const snapshots = await page.$$eval('[data-role]', (els) =>
      els.slice(0, 120).map((el) => ({
        role: el.getAttribute('data-role'),
        testId: el.getAttribute('data-testid'),
        text: (el.textContent || '').trim().slice(0, 80),
      }))
    );
    log(snapshots);
  } else {
    for (let i = 0; i < Math.min(2, lCount); i++) {
      const s = leadScroller.nth(i);
      const box = await s.boundingBox();
      const state = await s.evaluate((el) => ({
        scrollTop: el.scrollTop,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      }));
      log('lead scroller', i, 'box', box, 'state', state);
    }
    for (let i = 0; i < Math.min(2, mCount); i++) {
      const s = memScroller.nth(i);
      const state = await s.evaluate((el) => ({
        scrollTop: el.scrollTop,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      }));
      log('member scroller', i, 'state', state);
    }

    const prompt = page.getByPlaceholder(/Ask/).first();
    await prompt.waitFor({ state: 'visible', timeout: 10000 });

    const messages = [
      'Autoscroll probe 1',
      'Autoscroll probe 2',
      'Autoscroll probe 3',
      'Autoscroll probe 4',
      'Autoscroll probe 5',
    ];

    for (const text of messages) {
      await prompt.fill(text);
      await prompt.press('Enter');
      await page.waitForTimeout(500);
    }

    await page.waitForTimeout(5000);

    const leadAfter = await leadScroller.first().evaluate((el) => ({
      scrollTop: el.scrollTop,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      atBottom: el.scrollTop + el.clientHeight >= el.scrollHeight - 2,
    }));
    const memAfter = await memScroller.first().evaluate((el) => ({
      scrollTop: el.scrollTop,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      atBottom: el.scrollTop + el.clientHeight >= el.scrollHeight - 2,
    }));

    log('scroll states after messages', { leadAfter, memAfter });
  }

  await browser.close();
})();
