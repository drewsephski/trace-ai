import { chromium } from 'playwright';

async function getScrollState(locator: any) {
  return locator.evaluate((node: HTMLDivElement) => {
    const scrollTop = node.scrollTop;
    const clientHeight = node.clientHeight;
    const scrollHeight = node.scrollHeight;
    const atBottom = scrollTop + clientHeight >= scrollHeight - 6;
    return { scrollTop, clientHeight, scrollHeight, atBottom };
  });
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForMessageGrowth(page: any, role: string, prevCount: number, timeoutMs: number) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const count = await page.locator(`[data-role="${role}"] [data-testid^="message-"]`).count();
    if (count > prevCount) {
      return true;
    }
    await wait(500);
  }
  return false;
}

(async () => {
  const versionRes = await fetch('http://127.0.0.1:9230/json/version');
  if (!versionRes.ok) {
    throw new Error('CDP endpoint not available on 127.0.0.1:9230');
  }
  const version = (await versionRes.json()) as { webSocketDebuggerUrl?: string };
  const wsUrl = version.webSocketDebuggerUrl;
  if (!wsUrl) throw new Error('webSocketDebuggerUrl missing from CDP version info');

  const browser = await chromium.connectOverCDP(wsUrl);
  const contexts = browser.contexts();
  if (contexts.length === 0) throw new Error('No browser contexts found in CDP session');
  const context = contexts[0];
  const pages = context.pages();
  if (pages.length === 0) throw new Error('No pages found in CDP session');
  const page = pages[0];

  await page.setViewportSize({ width: 1600, height: 1200 });
  await page.bringToFront();
  await page.waitForLoadState('domcontentloaded', { timeout: 20000 });

  await page.keyboard.press('Escape').catch(() => {});
  await page.evaluate(() => {
    window.location.hash = '#/guid';
  });
  await page.waitForFunction(() => window.location.hash === '#/guid', { timeout: 10_000 }).catch(() => {});

  const createBtn = page.locator('[data-testid="team-create-btn"]');
  if (!(await createBtn.isVisible())) {
    throw new Error('Team create button was not visible at /guid');
  }
  await createBtn.click();

  const modal = page.locator('.team-create-modal').last();
  await modal.waitFor({ state: 'visible', timeout: 15_000 });

  const teamName = `E2E Local Codex Team ${Date.now()}`;
  const firstInput = modal.locator('input, textarea').first();
  await firstInput.fill(teamName);

  const codexOption = modal
    .locator('.team-create-modal [data-testid^="team-create-agent-option-"]')
    .filter({ hasText: /Codex/i })
    .first();

  if (!(await codexOption.count())) {
    throw new Error('Codex option not found in team leader picker.');
  }
  const codexOptionClass = await codexOption.getAttribute('class');
  if ((codexOptionClass ?? '').includes('cursor-not-allowed')) {
    throw new Error('Codex option is disabled in team picker.');
  }
  await codexOption.click();

  const modalCreateBtn = modal.locator('.arco-btn-primary');
  await modalCreateBtn.waitFor({ state: 'visible', timeout: 5_000 });
  if (await modalCreateBtn.isDisabled()) {
    throw new Error('Create Team button still disabled after selecting Codex leader.');
  }
  await modalCreateBtn.click();

  await page.waitForURL(/\/team\//, { timeout: 30_000 });
  const teamHash = await page.evaluate(() => window.location.hash);
  const teamMatch = teamHash.match(/#\/team\/([^/?#]+)/);
  const teamId = teamMatch?.[1];
  console.log(`Team created: ${teamName} (${teamId ?? 'unknown'})`);

  const tabBar = page.locator('[data-testid="team-tab-bar"]');
  await tabBar.waitFor({ state: 'visible', timeout: 15_000 });

  const leaderTextArea = page.locator('[data-role="leader"] textarea').first();
  await leaderTextArea.waitFor({ state: 'visible', timeout: 15_000 });
  const leaderScroller = page.locator('[data-role="leader"] [data-testid="message-list-scroller"]').first();

  const initialLeaderState = await getScrollState(leaderScroller);
  console.log(
    `Initial leader scroll atBottom=${initialLeaderState.atBottom} scrollTop=${initialLeaderState.scrollTop}`
  );

  const beforeLeaderCount = await page.locator('[data-role="leader"] [data-testid^="message-"]').count();
  await leaderTextArea.fill(`Please echo: local-agent-stream-check-${Date.now()}`);
  await leaderTextArea.press('Enter');

  const leaderGotMessage = await waitForMessageGrowth(page, 'leader', beforeLeaderCount, 45_000);
  console.log(`Leader message growth observed: ${leaderGotMessage}`);

  if (leaderGotMessage) {
    for (let i = 0; i < 12; i += 1) {
      const state = await getScrollState(leaderScroller);
      console.log(`Leader auto-scroll sample ${i + 1}: atBottom=${state.atBottom}`);
      await wait(750);
    }
  } else {
    console.log('Leader stream did not add any message within timeout (possible backend auth/agent issue).');
  }

  const memberName = `E2E Local Codex Member ${Date.now()}`;
  await leaderTextArea.fill(`Add a codex type member named ${memberName}`);
  await leaderTextArea.press('Enter');

  const memberTab = tabBar.locator('[data-testid^="team-tab-"]').filter({ hasText: memberName }).first();
  await memberTab.waitFor({ state: 'visible', timeout: 90_000 });
  console.log(`Member tab appeared: ${memberName}`);

  const activeBadge = memberTab.locator('xpath=following-sibling::span[@aria-label="active"]');
  await activeBadge.waitFor({ state: 'hidden', timeout: 60_000 }).catch(() => {});

  await memberTab.click();
  const memberScroller = page.locator('[data-role="member"] [data-testid="message-list-scroller"]').first();
  const memberTextArea = page.locator('[data-role="member"] textarea').first();
  await memberTextArea.waitFor({ state: 'visible', timeout: 15_000 });

  const initialMemberState = await getScrollState(memberScroller);
  console.log(
    `Initial member scroll atBottom=${initialMemberState.atBottom} scrollTop=${initialMemberState.scrollTop}`
  );

  const beforeMemberCount = await page.locator('[data-role="member"] [data-testid^="message-"]').count();
  await memberTextArea.fill(`Member stream check ${Date.now()} with concise response.`);
  await memberTextArea.press('Enter');

  const memberGrowth = await waitForMessageGrowth(page, 'member', beforeMemberCount, 45_000);
  console.log(`Member message growth observed: ${memberGrowth}`);

  if (memberGrowth) {
    for (let i = 0; i < 12; i += 1) {
      const state = await getScrollState(memberScroller);
      console.log(`Member auto-scroll sample ${i + 1}: atBottom=${state.atBottom}`);
      await wait(750);
    }
  }

  const manualTop = await memberScroller.evaluate((node: HTMLDivElement) => {
    node.scrollTop = 0;
    return node.scrollTop;
  });
  console.log(`Member manual scroll setTop=${manualTop}`);

  await memberTextArea.fill(`Another message while not at bottom ${Date.now()}.`);
  await memberTextArea.press('Enter');

  await wait(6000);
  const afterManualScroll = await getScrollState(memberScroller);
  console.log(
    `Member scroller after sending while up: atBottom=${afterManualScroll.atBottom}, scrollTop=${afterManualScroll.scrollTop}, scrollHeight=${afterManualScroll.scrollHeight}`
  );

  const scrollButton = page.locator('.scroll-to-bottom-btn');
  const showBtn = await scrollButton
    .first()
    .isVisible()
    .catch(() => false);
  console.log(`Scroll-to-bottom button visible after manual scroll + new message: ${showBtn}`);

  if (showBtn) {
    await scrollButton.first().click();
    await wait(500);
    const recovered = await getScrollState(memberScroller);
    console.log(`Member scroller after manual recover click: atBottom=${recovered.atBottom}`);
  }

  const finalLeaderState = await getScrollState(leaderScroller);
  console.log(
    `Final leader scroller atBottom=${finalLeaderState.atBottom}, scrollTop=${finalLeaderState.scrollTop}, scrollHeight=${finalLeaderState.scrollHeight}`
  );

  const screenshotPath = `/tmp/trace-team-local-${Date.now()}.png`;
  await page.screenshot({ path: screenshotPath });
  console.log(`Screenshot: ${screenshotPath}`);

  const failures: string[] = [];
  if (!leaderGotMessage) failures.push('Leader message did not stream after send');
  if (!memberGrowth) failures.push('Member message did not stream after send');
  if (!initialLeaderState.atBottom) failures.push('Leader scroller not bottom on open team');
  if (!initialMemberState.atBottom) failures.push('Member scroller not bottom on open member tab');

  if (failures.length > 0) {
    console.log('RESULT: FAIL');
    for (const failure of failures) {
      console.log(`- ${failure}`);
    }
    process.exitCode = 1;
  } else {
    console.log('RESULT: PASS');
  }

  await browser.close();
})();
