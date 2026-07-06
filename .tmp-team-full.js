const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9230');
  const context = browser.contexts()[0];
  if (!context) throw new Error('No CDP context');
  const page = context.pages()[0];

  const log = (...args) => console.log(...args);
  await page.bringToFront();
  await page.waitForLoadState('networkidle', { timeout: 30000 });
  log('start url', page.url());

  // If a stale modal is open, close it.
  const openModal = page.locator('.arco-modal');
  if ((await openModal.count()) > 0) {
    const modalVisible = await openModal
      .first()
      .isVisible()
      .catch(() => false);
    if (modalVisible) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      await openModal
        .first()
        .waitFor({ state: 'hidden', timeout: 5000 })
        .catch(() => {});
    }
  }

  const createBtn = page.getByTestId('team-create-btn');
  await createBtn.waitFor({ state: 'visible', timeout: 12000 });
  await createBtn.click({ force: true });
  log('clicked team-create-btn');

  const modal = page.locator('.arco-modal').first();
  await modal.waitFor({ state: 'visible', timeout: 12000 });
  log(
    'modal visible',
    await modal
      .locator('.arco-modal-title')
      .textContent()
      .catch(() => '')
  );

  const nameInput = page.getByTestId('team-create-name-input');
  await nameInput.waitFor({ state: 'visible', timeout: 12000 });
  const teamName = `E2E Team ${Date.now()}`;
  await nameInput.fill(teamName);

  const leaderSearch = page.getByTestId('team-create-leader-search');
  await leaderSearch.fill('Codex');
  await leaderSearch.press('Enter');
  await page.waitForTimeout(300);

  const options = page.locator('[data-testid^="team-create-agent-option-"]');
  await options.first().waitFor({ state: 'visible', timeout: 10000 });
  const optionData = await options.evaluateAll((els) =>
    els.map((el) => ({ id: el.getAttribute('data-testid'), text: (el.textContent || '').trim().replace(/\s+/g, ' ') }))
  );
  log('option count', optionData.length);
  optionData.slice(0, 20).forEach((o, idx) => log('option', idx, o.id, o.text));

  const codexOptions = await options.filter({ hasText: /Codex/i }).all();
  if (codexOptions.length === 0) throw new Error('No Codex option found');

  await codexOptions[0].click();
  log('leader selected', await codexOptions[0].textContent());

  // Optional: click one more matching option as member if available to create a multi-agent team.
  if (codexOptions.length > 1) {
    await codexOptions[1].scrollIntoViewIfNeeded().catch(() => {});
    await codexOptions[1].click();
    log('member candidate selected');
  }

  const createTeamBtn = modal.locator('button:has-text("Create Team")');
  await createTeamBtn.waitFor({ state: 'visible', timeout: 12000 });
  const enabled = await createTeamBtn.isEnabled();
  log('createTeamBtn enabled', enabled);
  if (!enabled) {
    const disabledReason = await createTeamBtn.evaluate((el) => ({
      disabled: el.disabled,
      label: el.getAttribute('aria-disabled'),
    }));
    log('disabled reason', disabledReason);
    throw new Error('Create Team button still disabled');
  }
  await createTeamBtn.click({ force: true });
  log('clicked Create Team');

  await page.waitForLoadState('networkidle', { timeout: 30000 });
  await page.waitForTimeout(1200);
  const url = page.url();
  log('post-create url', url);

  const teamTab = page.locator('[data-testid^="team-tab-"]').first();
  if ((await teamTab.count()) > 0) {
    const label = await teamTab.textContent();
    log('team tab', label);
  }

  const roles = await page.$$eval('[data-role]', (els) => [
    ...new Set(els.map((el) => el.getAttribute('data-role')).filter(Boolean)),
  ]);
  log('roles present', JSON.stringify(roles));

  const messageScrollerCandidates = await page.$$('[data-testid*="message-list-scroller"]');
  log('scroller count', messageScrollerCandidates.length);
  for (const [i, scroller] of messageScrollerCandidates.entries()) {
    const info = await scroller.evaluate((el) => ({
      testId: el.getAttribute('data-testid'),
      role: el.closest('[data-role]')?.getAttribute('data-role'),
      scrollTop: el.scrollTop,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      atBottom: el.scrollTop + el.clientHeight >= el.scrollHeight - 4,
    }));
    log('scroller', i, info);
  }

  const allStreams = await page.locator('[data-role="stream"]').count();
  log('stream role count', allStreams);
  const streamEls = page.locator('[data-role="stream"]');
  const streamTexts = await streamEls.evaluateAll((els) =>
    els.map((el, idx) => ({
      idx,
      testId: el.getAttribute('data-testid'),
      role: el.parentElement?.getAttribute('data-role') || el.closest('[data-role]')?.getAttribute('data-role'),
      text: (el.textContent || '').trim().slice(0, 160),
    }))
  );
  log('streams', JSON.stringify(streamTexts, null, 2));

  const sendInput = page.getByTestId('sendbox-input').first();
  await sendInput.waitFor({ state: 'visible', timeout: 12000 });
  log('send input ready');

  const messages = [];
  for (let i = 1; i <= 12; i++) {
    const message = `Stream autoscroll probe #${i} ${Date.now()}`;
    messages.push(message);
    await sendInput.fill(message);
    await sendInput.press('Enter');
    await page.waitForTimeout(700);
  }
  await page.waitForTimeout(2500);

  const afterCounts = [];
  for (const [i, scroller] of (await messageScrollerCandidates).entries()) {
    const info = await scroller.evaluate((el) => ({
      testId: el.getAttribute('data-testid'),
      scrollTop: el.scrollTop,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      atBottom: el.scrollTop + el.clientHeight >= el.scrollHeight - 4,
    }));
    afterCounts.push(info);
  }

  for (const [idx, text] of messages.entries()) {
    const found = await page
      .getByText(text, { exact: false })
      .first()
      .count()
      .catch(() => 0);
    log('message seen', idx + 1, !!found);
  }

  log('scroller after messages', JSON.stringify(afterCounts, null, 2));
  const listItems = await page.$$eval('[data-testid*="message-list-item"]', (els) => els.length);
  log('message list items', listItems);

  const finalSnapshot = await page.$$eval('[data-testid*="team-chat"]', (els) =>
    els.slice(0, 50).map((el) => ({
      id: el.getAttribute('data-testid'),
      text: (el.textContent || '').trim().slice(0, 180),
    }))
  );
  log('team-chat related nodes', JSON.stringify(finalSnapshot, null, 2));

  await browser.close();
})();
